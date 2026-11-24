import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { claimQueuedJob, parseDesktopStatus, recoverInFlight, validateBrokerRecord } from './broker-state.mjs';
import { nativeOutcome, saveProof } from './proof.mjs';

function tempRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'three-acts-broker-'));
  for (const name of ['requests', 'responses', 'in-flight', 'unknown']) {
    fs.mkdirSync(path.join(root, name));
  }
  return root;
}

test('startup quarantines unfinished claims without replaying them and keeps unclaimed work queued', t => {
  const root = tempRoot();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const claimedName = '001-claimed.json';
  const queuedName = '002-not-claimed.json';
  const claimedJob = { owner: '/root/component_triads', request: { name: 'figma_execute', arguments: { code: 'mutate' } } };
  fs.writeFileSync(path.join(root, 'requests', claimedName), JSON.stringify(claimedJob));
  fs.writeFileSync(path.join(root, 'requests', queuedName), JSON.stringify({ owner: '/root/other', request: { name: 'figma_get_status', arguments: {} } }));

  const claim = claimQueuedJob(root, claimedName);
  assert.ok(claim);
  recoverInFlight(root);

  assert.deepEqual(fs.readdirSync(path.join(root, 'requests')), [queuedName]);
  assert.deepEqual(fs.readdirSync(path.join(root, 'in-flight')), []);
  assert.deepEqual(fs.readdirSync(path.join(root, 'unknown')), [claimedName]);
  const summary = JSON.parse(fs.readFileSync(path.join(root, 'responses', `${claimedName}.summary`), 'utf8'));
  assert.equal(summary.status, 'unknown');
  assert.equal(summary.nativeSuccess, null);
  assert.equal(summary.nativeFailure, null);
  assert.match(summary.reason, /Inspect live Figma state/);

  recoverInFlight(root);
  assert.deepEqual(fs.readdirSync(path.join(root, 'requests')), [queuedName]);
  assert.ok(claimQueuedJob(root, queuedName));
  assert.deepEqual(fs.readdirSync(path.join(root, 'requests')), []);
  assert.deepEqual(fs.readdirSync(path.join(root, 'unknown')), [claimedName]);
});

test('proof summary recognizes explicit native failure while generic text stays unknown', t => {
  const root = tempRoot();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const failure = { content: [{ type: 'text', text: '{"success":false,"message":"rejected"}' }] };
  assert.deepEqual(nativeOutcome(failure), {
    nativeSuccess: false,
    nativeFailure: true,
  });
  const failureSummary = saveProof({ result: failure }, path.join(root, 'failed.json'));
  assert.equal(failureSummary.nativeFailure, true);
  assert.equal(failureSummary.isError, true);
  const generic = { content: [{ type: 'text', text: 'Mutation complete' }] };
  assert.deepEqual(nativeOutcome(generic), {
    nativeSuccess: null,
    nativeFailure: null,
  });
  const genericSummary = saveProof({ result: generic }, path.join(root, 'generic.json'));
  assert.equal(genericSummary.nativeFailure, null);
  assert.equal(genericSummary.isError, false);
});

test('broker health requires a live PID from this OS boot and a ready record', () => {
  const options = { now: 20_000, bootEpochMs: 1_000, isAlive: pid => pid === 41 };
  const healthy = { pid: 41, startedAt: new Date(2_000).toISOString(), bootEpochMs: 1_000, ready: true };
  assert.equal(validateBrokerRecord(healthy, options).healthy, true);
  assert.equal(validateBrokerRecord({ ...healthy, pid: 42 }, options).reason, 'broker PID is not alive');
  assert.equal(validateBrokerRecord({ ...healthy, startedAt: new Date(500).toISOString() }, options).healthy, false);
  assert.equal(validateBrokerRecord({ ...healthy, bootEpochMs: 9_000 }, options).reason, 'broker boot marker does not match this boot');
  assert.equal(validateBrokerRecord({ ...healthy, ready: false }, options).reason, 'broker is still starting');
});

test('startup status rejects a disconnected Desktop Bridge', () => {
  const result = { content: [{ type: 'text', text: JSON.stringify({
    setup: { valid: false, probeResult: { success: false } },
    transport: { active: 'none', websocket: { available: false } },
  }) }] };
  assert.deepEqual(parseDesktopStatus(result, 'KYhh7BX4OwVVbUPkaRwN7Z'), {
    healthy: false,
    reason: 'Figma Desktop Bridge setup.valid is not true',
  });
});

test('startup status rejects a connected non-primary file', () => {
  const result = { content: [{ type: 'text', text: JSON.stringify({
    setup: { valid: true, probeResult: { success: true } },
    transport: { active: 'websocket', websocket: { available: true } },
    currentFileKey: 'another-file-key',
  }) }] };
  assert.deepEqual(parseDesktopStatus(result, 'KYhh7BX4OwVVbUPkaRwN7Z'), {
    healthy: false,
    reason: 'Figma is not connected to the primary file',
  });
});

test('startup status accepts a probed websocket connection to the primary file', () => {
  const result = { content: [{ type: 'text', text: JSON.stringify({
    setup: { valid: true, probeResult: { success: true } },
    transport: { active: 'websocket', websocket: { available: true } },
    currentFileKey: 'KYhh7BX4OwVVbUPkaRwN7Z',
  }) }] };
  assert.deepEqual(parseDesktopStatus(result, 'KYhh7BX4OwVVbUPkaRwN7Z'), {
    healthy: true,
    currentFileKey: 'KYhh7BX4OwVVbUPkaRwN7Z',
    transport: 'websocket',
    probeSuccess: true,
  });
});

test('desktop caller rejects raw arguments before queueing', t => {
  const root = tempRoot();
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const requestFile = path.join(root, 'raw-arguments.json');
  fs.writeFileSync(requestFile, JSON.stringify({ fileKey: 'KYhh7BX4OwVVbUPkaRwN7Z', code: 'mutate', timeout: 10 }));
  const script = fileURLToPath(new URL('./desktop-call.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, '/root/component_triads', requestFile], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Expected an MCP request object/);
});
