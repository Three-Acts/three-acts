import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveProof } from './proof.mjs';

const bootEpoch = () => Date.now() - os.uptime() * 1000;

export function validateBrokerRecord(record, {
  now = Date.now(),
  bootEpochMs = bootEpoch(),
  allowStarting = false,
  isAlive = pid => {
    try { process.kill(pid, 0); return true; }
    catch (error) { return error.code === 'EPERM'; }
  },
} = {}) {
  if (!record || !Number.isSafeInteger(record.pid) || record.pid < 1) return { healthy: false, reason: 'invalid PID' };
  const startedAt = Date.parse(record.startedAt);
  if (!Number.isFinite(startedAt) || startedAt < bootEpochMs || startedAt > now) {
    return { healthy: false, reason: 'broker start time does not match this boot' };
  }
  if (record.bootEpochMs !== undefined
    && (!Number.isFinite(record.bootEpochMs) || Math.abs(record.bootEpochMs - bootEpochMs) > 5000)) {
    return { healthy: false, reason: 'broker boot marker does not match this boot' };
  }
  if (!isAlive(record.pid)) return { healthy: false, reason: 'broker PID is not alive' };
  if (!allowStarting && ((record.ready !== undefined && record.ready !== true) || record.phase === 'starting')) {
    return { healthy: false, reason: 'broker is still starting' };
  }
  return { healthy: true, pid: record.pid, startedAt: new Date(startedAt).toISOString() };
}

export function readBrokerHealth(root, options = {}) {
  const file = path.join(root, 'server.json');
  let record;
  try { record = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (error) {
    return { healthy: false, reason: error.code === 'ENOENT' ? 'broker PID file is missing' : 'broker PID file is invalid' };
  }
  return validateBrokerRecord(record, options);
}

export function readBrokerRecord(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'server.json'), 'utf8')); }
  catch { return null; }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStatusPayload(value) {
  return isObject(value?.setup) || isObject(value?.transport);
}

export function parseDesktopStatus(result, primaryFileKey) {
  if (result?.isError === true) return { healthy: false, reason: 'status tool returned an MCP error' };
  const candidates = [];
  if (isObject(result?.structuredContent)) candidates.push(result.structuredContent);
  if (isStatusPayload(result)) candidates.push(result);
  for (const block of result?.content ?? []) {
    if (block.type !== 'text' || typeof block.text !== 'string') continue;
    try {
      const value = JSON.parse(block.text.trim());
      if (isStatusPayload(value)) candidates.push(value);
    } catch { /* Non-JSON text cannot establish desktop health. */ }
  }
  const status = candidates.find(isStatusPayload);
  if (!status) return { healthy: false, reason: 'status response did not contain JSON setup and transport fields' };
  if (status.setup?.valid !== true) return { healthy: false, reason: 'Figma Desktop Bridge setup.valid is not true' };
  if (status.transport?.active !== 'websocket' || status.transport?.websocket?.available !== true) {
    return { healthy: false, reason: 'Figma websocket transport is not active and connected' };
  }
  if (status.currentFileKey !== primaryFileKey) return { healthy: false, reason: 'Figma is not connected to the primary file' };
  if (status.setup?.probeResult?.success !== true) return { healthy: false, reason: 'Figma Desktop probe did not succeed' };
  return {
    healthy: true,
    currentFileKey: status.currentFileKey,
    transport: status.transport.active,
    probeSuccess: true,
  };
}

export function writeJsonAtomic(destination, value) {
  fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
  const temporary = `${destination}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(value)}\n`, { mode: 0o600, flag: 'wx' });
  fs.renameSync(temporary, destination);
}

export function claimQueuedJob(root, name) {
  const source = path.join(root, 'requests', name);
  const claimed = path.join(root, 'in-flight', name);
  fs.mkdirSync(path.dirname(claimed), { recursive: true, mode: 0o700 });
  try { fs.renameSync(source, claimed); return claimed; }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

const finalStatus = status => status === 'completed' || status === 'native_failure';
const readSummary = file => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return null; }
};

function saveUnknown(root, name, job) {
  const output = path.join(root, 'responses', name);
  const summaryFile = `${output}.summary`;
  const existing = readSummary(summaryFile);
  if (finalStatus(existing?.status)) return;

  if (!fs.existsSync(output)) {
    saveProof({
      status: 'unknown',
      unknown: true,
      owner: job?.owner,
      request: job?.request,
      reason: 'A claimed call had no durable completion record. Inspect live Figma state before any retry.',
    }, output);
  }
  writeJsonAtomic(summaryFile, {
    responseFile: output,
    status: 'unknown',
    unknown: true,
    isError: false,
    nativeSuccess: null,
    nativeFailure: null,
    images: [],
    preview: [],
    reason: 'A claimed call had no durable completion record. Inspect live Figma state before any retry.',
  });
}

export function quarantineClaim(root, claimedPath) {
  const name = path.basename(claimedPath);
  const quarantined = path.join(root, 'unknown', name);
  fs.mkdirSync(path.dirname(quarantined), { recursive: true, mode: 0o700 });
  let job;
  try { job = JSON.parse(fs.readFileSync(claimedPath, 'utf8')); }
  catch { job = { malformedClaim: true }; }
  const summary = readSummary(path.join(root, 'responses', `${name}.summary`));
  if (finalStatus(summary?.status)) {
    fs.rmSync(claimedPath, { force: true });
    return { status: summary.status, name };
  }
  fs.renameSync(claimedPath, quarantined);
  saveUnknown(root, name, job);
  return { status: 'unknown', name };
}

export function recoverInFlight(root) {
  const inFlight = path.join(root, 'in-flight');
  const unknown = path.join(root, 'unknown');
  fs.mkdirSync(inFlight, { recursive: true, mode: 0o700 });
  fs.mkdirSync(unknown, { recursive: true, mode: 0o700 });

  for (const name of fs.readdirSync(inFlight).filter(entry => entry.endsWith('.json')).sort()) {
    quarantineClaim(root, path.join(inFlight, name));
  }
  for (const name of fs.readdirSync(unknown).filter(entry => entry.endsWith('.json')).sort()) {
    const file = path.join(unknown, name);
    let job;
    try { job = JSON.parse(fs.readFileSync(file, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') continue; job = { malformedClaim: true }; }
    saveUnknown(root, name, job);
  }
}
