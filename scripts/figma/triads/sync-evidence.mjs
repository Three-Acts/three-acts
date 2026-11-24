// Administrative packaging only: this script never calls or mutates Figma.
import fs from 'node:fs';
import path from 'node:path';

const runtime = process.argv[2] || path.resolve('output/figma/.triad-runtime');
const docs = path.resolve('docs/design-system');
const ledgerPath = path.join(docs, 'figma-state.json');
const read = file => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(temporary, file);
};
const manifest = read(path.join(runtime, 'manifest.json'));
const registrations = read(path.join(runtime, 'agents.json')) || {};
const ledger = read(ledgerPath);
if (!manifest || !ledger) throw new Error('Runtime manifest and native ID ledger are required');
const recordedVerdict = report => {
  for (const value of [report?.overall, report?.verdict, report?.status, report?.result]) {
    const candidate = typeof value === 'string' ? value : value?.verdict || value?.status || value?.result;
    if (typeof candidate === 'string' && ['PASS', 'FAIL', 'INCONCLUSIVE'].includes(candidate.toUpperCase())) return candidate.toUpperCase();
  }
  return null;
};

const entries = manifest.tasks.map(task => {
  const id = task.id;
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error(`Invalid task ID: ${id}`);
  const roles = {};
  for (const role of ['code', 'design', 'verify']) {
    const file = path.join(runtime, id, `${role}.json`);
    const data = read(file);
    roles[role] = { file: data ? file : null, data, updatedAt: data ? fs.statSync(file).mtime.toISOString() : null };
  }
  const design = roles.design.data;
  const verdict = recordedVerdict(roles.verify.data);
  if (design) {
    const patch = design.statePatch ?? design.statePatches ?? {};
    const handoff = ledger.triadHandoffs ||= {};
    handoff[id] = {
      ...handoff[id],
      designArtifact: roles.design.file,
      statePatch: patch,
      verificationArtifact: roles.verify.file,
      status: verdict || 'awaiting-independent-verification',
      artifactUpdatedAt: { design: roles.design.updatedAt, verify: roles.verify.updatedAt },
    };
    if (patch && !Array.isArray(patch) && typeof patch === 'object') {
      for (const category of ['components', 'documentation', 'masters', 'pages']) {
        for (const [name, value] of Object.entries(patch[category] || {})) {
          const nodeId = typeof value === 'string' ? value : value?.id;
          if (/^\d+:\d+$/.test(nodeId || '')) (ledger[category] ||= {})[name] = nodeId;
        }
      }
      for (const [category, prefix] of [['variables', 'VariableID:'], ['effects', 'S:']]) {
        for (const [name, value] of Object.entries(patch[category] || {})) {
          if (typeof value === 'string' && value.startsWith(prefix)) (ledger[category] ||= {})[name] = value;
        }
      }
      if (id === 'foundations') {
        for (const [name, value] of Object.entries(patch.collections || {})) {
          if (ledger.collections[name] && Number.isInteger(value.count)) ledger.collections[name].count = value.count;
        }
        Object.assign(ledger.counts ||= {}, patch.counts || {});
        if (verdict === 'PASS' && patch.variables?.['Layout/dropzone/min-height'] && handoff[id].pendingRevision2) {
          handoff[id].pendingRevision2.status = 'PASS; focused addendum recorded';
          handoff[id].pendingRevision2.verificationArtifact = roles.verify.file;
        }
      }
      if (id === 'button') {
        for (const key of ['buttonSet', 'buttonLookup', 'componentSetVariantAxis', 'buttonDocumentationExamples']) {
          if (patch[key] !== undefined) ledger[key] = patch[key];
        }
      }
    }
  }
  // Retain source reports verbatim. A recorded PASS is not a new live audit.
  for (const [role, artifact] of Object.entries(roles)) {
    if (artifact.data) write(path.join(docs, 'triads', id, `${role}.json`), artifact.data);
  }
  return {
    id,
    agents: registrations[id] || null,
    artifacts: Object.fromEntries(Object.entries(roles).map(([role, artifact]) => [role, { file: artifact.file, updatedAt: artifact.updatedAt }])),
    recordedVerdict: verdict,
  };
});
const summary = {
  totalEntries: entries.length,
  registeredTriads: Object.keys(registrations).length,
  registeredRoleAssignments: Object.values(registrations).reduce((sum, roles) => sum + Object.keys(roles).length, 0),
  artifacts: Object.fromEntries(['code', 'design', 'verify'].map(role => [role, entries.filter(entry => entry.artifacts[role].file).length])),
  recordedPasses: entries.filter(entry => entry.recordedVerdict === 'PASS').length,
};
// Keep the tracked ownership/dependency snapshot aligned with the runtime manifest.
write(path.join(docs, 'triad-manifest.json'), manifest);
write(ledgerPath, ledger);
write(path.join(docs, 'triad-progress.json'), {
  generatedAt: new Date().toISOString(),
  note: 'Artifact index and recorded verifier verdicts; not an independent live Figma acceptance check. Artifact timestamps are retained for revision review. registeredRoleAssignments counts canonical role identities reserved in agents.json; it does not mean those roles are currently spawned or active.',
  summary,
  entries,
});
console.log(JSON.stringify(summary));
