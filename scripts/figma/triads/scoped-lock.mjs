import fs from 'node:fs';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const root = process.env.CMS_FIGMA_LOCK_ROOT || fileURLToPath(new URL('../../../output/figma/.triad-runtime/', import.meta.url)).replace(/\/$/, '');
const [action, owner, requestedScope = '*'] = process.argv.slice(2);
const started = Date.now();
const queueDir = `${root}/figma.queue`;
const locksDir = `${root}/figma.scoped-locks`;
const legacyDir = `${root}/figma.lock`;
const gate = `${root}/figma.lock-gate`;
for (const dir of [queueDir, locksDir]) fs.mkdirSync(dir, { recursive: true });
const read = file => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
};
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const key = (name, scope) => scope === '*' ? hash(name) : hash(`${name}\0${scope}`);
const ticketPath = (name, scope = requestedScope) => `${queueDir}/${key(name, scope)}.json`;
const lockPath = (name, scope = requestedScope) => `${locksDir}/${key(name, scope)}.json`;
const write = (file, value) => {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value));
  fs.renameSync(temporary, file);
};
const conflicts = (a, b) => a === '*' || b === '*' || a === b;
if (requestedScope !== '*') {
  if (!/^[A-Za-z0-9_-]+\/[0-9]+:[0-9]+$/.test(requestedScope)) throw new Error('Scope must be canonical fileKey/pageId, or * for global');
  const [fileKey, pageId] = requestedScope.split('/');
  const registry = read(`${root}/scope-registry.json`);
  if (!registry?.files?.[fileKey]?.includes(pageId)) throw new Error('Unknown page scope; use the registered fileKey/pageId or global *');
}
const enabled = () => process.env.CMS_FIGMA_SCOPED_ENABLED === '1'
  || Date.now() >= (read(`${root}/scoped-lock-enabled.json`)?.notBeforeEpochMs ?? Infinity);
const active = () => {
  const legacy = read(`${legacyDir}/owner.json`);
  return [
    ...(legacy ? [{ ...legacy, scope: '*', legacy: true }] : fs.existsSync(legacyDir) ? [{ owner: '(legacy acquisition in progress)', scope: '*', legacy: true, unknownOwner: true }] : []),
    ...fs.readdirSync(locksDir).filter(name => name.endsWith('.json')).flatMap(name => {
      const entry = read(`${locksDir}/${name}`);
      return entry ? [entry] : [];
    }),
  ];
};
const queue = () => fs.readdirSync(queueDir).filter(name => name.endsWith('.json')).flatMap(name => {
  const file = `${queueDir}/${name}`;
  const entry = read(file);
  if (!entry) return [];
  if (Date.now() - entry.lastSeen > 120_000) { fs.rmSync(file, { force: true }); return []; }
  return [{ ...entry, scope: entry.scope || '*' }];
}).sort((a, b) => a.requestedAt - b.requestedAt || a.owner.localeCompare(b.owner));

function gated(fn) {
  try { fs.mkdirSync(gate); }
  catch (error) { if (error.code === 'EEXIST') return null; throw error; }
  try {
    write(`${gate}/owner.json`, { pid: process.pid, created: new Date().toISOString(), action, owner });
    return fn();
  } finally {
    fs.rmSync(`${gate}/owner.json`, { force: true });
    fs.rmdirSync(gate);
  }
}
const gateDiagnostic = () => read(`${gate}/owner.json`) || { reason: 'gate acquisition in progress' };
const pause = () => new Promise(resolve => setTimeout(resolve, 100));
if (action !== 'status' && !owner) throw new Error('A stable owner name is required');
let result;
if (action === 'acquire' || action === 'wait') {
  const deadline = started + (action === 'wait' ? 20_000 : 0);
  do {
    result = gated(() => {
      const holders = active();
      const own = holders.find(entry => entry.owner === owner && entry.scope === requestedScope);
      if (own) return { acquired: false, reason: 'already-held; resume the prior call', holder: own };
      if (requestedScope !== '*' && !enabled()) return { acquired: false, reason: 'page-scopes-not-enabled' };
      const scope = requestedScope;
      const file = ticketPath(owner, scope);
      const old = read(file);
      write(file, { owner, scope, requestedAt: old?.requestedAt ?? started, lastSeen: Date.now() });
      const waiting = queue();
      const index = waiting.findIndex(entry => entry.owner === owner && entry.scope === scope);
      const earlier = waiting.slice(0, index).find(entry => conflicts(entry.scope, scope));
      const holder = holders.find(entry => conflicts(entry.scope, scope));
      if (earlier || holder) return { acquired: false, scope, holder: holder || null, next: earlier?.owner, position: index + 1 };
      const entry = { owner, scope, created: new Date().toISOString() };
      if (scope === '*') {
        // Keep the original directory for safe migration from in-flight v1 calls.
        try { fs.mkdirSync(legacyDir); }
        catch (error) { if (error.code === 'EEXIST') return { acquired: false, scope, holder: read(`${legacyDir}/owner.json`) }; throw error; }
        write(`${legacyDir}/owner.json`, entry);
      } else write(lockPath(owner, scope), entry);
      fs.rmSync(file, { force: true });
      return { acquired: true, ...entry };
    }) || { acquired: false, reason: 'coordination-busy', gate: gateDiagnostic() };
    if (result.acquired || result.reason?.startsWith('already-held') || Date.now() >= deadline) break;
    await pause();
  } while (Date.now() <= deadline);
  if (!result.acquired) process.exitCode = 75;
} else if (['release', 'cancel', 'status'].includes(action)) {
  const deadline = started + 2_000;
  do {
    result = gated(() => {
      if (action === 'status') {
        const holders = active();
        return { ...(holders.length === 1 ? holders[0] : { held: holders.length > 0 }), holders, queue: queue().map(({ owner, scope }) => ({ owner, scope })) };
      }
      if (action === 'cancel') { fs.rmSync(ticketPath(owner), { force: true }); return { cancelled: true, owner, scope: requestedScope }; }
      const holders = active();
      const own = holders.find(entry => entry.owner === owner && entry.scope === requestedScope);
      if (!own && holders.length) throw new Error(`No held lock belongs to ${owner}`);
      if (own?.legacy) fs.rmSync(legacyDir, { recursive: true });
      else if (own) fs.rmSync(lockPath(owner), { force: true });
      fs.rmSync(ticketPath(owner), { force: true });
      return { released: Boolean(own), owner, scope: requestedScope };
    });
    if (result || Date.now() >= deadline) break;
    await pause();
  } while (Date.now() <= deadline);
  if (!result) throw new Error(`Coordination gate busy; retry without calling Figma. Gate diagnostic: ${JSON.stringify(gateDiagnostic())}`);
} else throw new Error('Use acquire|wait|release|cancel|status');
console.log(JSON.stringify(result));
