// Shared, serialized client for the already-configured native Desktop Bridge.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { saveProof } from './proof.mjs';
import {
  claimQueuedJob,
  parseDesktopStatus,
  quarantineClaim,
  readBrokerRecord,
  recoverInFlight,
  validateBrokerRecord,
  writeJsonAtomic,
} from './broker-state.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const runtime = path.join(repo, 'output/figma/.triad-runtime');
const root = path.join(runtime, 'desktop-broker');
const pidFile = path.join(root, 'server.json');
const primaryFileKey = 'KYhh7BX4OwVVbUPkaRwN7Z';
const startupHealthGraceMs = 10_000;
const allowed = new Set([
  'figma_get_status',
  'figma_list_open_files',
  'figma_search_components',
  'figma_execute',
  'figma_capture_screenshot',
]);

function lock(action, owner) {
  const result = spawnSync(process.execPath, [
    path.join(repo, 'scripts/figma/triads/lock.mjs'), action, owner, '*',
  ], { encoding: 'utf8', timeout: 25_000 });
  if (result.error) throw result.error;
  let value = {};
  if (result.stdout?.trim()) value = JSON.parse(result.stdout.trim());
  return { ...value, exit: result.status, stderr: result.stderr };
}

function prepareDirectories() {
  for (const name of ['requests', 'responses', 'in-flight', 'unknown']) {
    fs.mkdirSync(path.join(root, name), { recursive: true, mode: 0o700 });
  }
}

function reservePid(instanceId) {
  const previous = readBrokerRecord(root);
  if (previous) {
    const live = validateBrokerRecord(previous, { allowStarting: true });
    if (live.healthy) throw new Error(`Owned shared broker is already running (pid ${previous.pid})`);
  }
  if (fs.existsSync(pidFile)) fs.rmSync(pidFile, { force: true });
  const bootEpochMs = Date.now() - os.uptime() * 1000;
  const record = {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    bootEpochMs,
    instanceId,
    phase: 'starting',
    ready: false,
  };
  fs.writeFileSync(pidFile, `${JSON.stringify(record)}\n`, { mode: 0o600, flag: 'wx' });
  return record;
}

function removeOwnedPid(instanceId) {
  const current = readBrokerRecord(root);
  if (current?.pid === process.pid && current.instanceId === instanceId) fs.rmSync(pidFile, { force: true });
}

async function acquireGlobal(owner) {
  const result = lock('wait', owner);
  if (result.acquired === true) return true;
  try { lock('cancel', owner); } catch {}
  if (result.reason?.startsWith('already-held')) throw new Error('Broker startup lease is unexpectedly already held');
  if (result.exit === 75) {
    throw new Error('Global startup lease is busy; inspect any UNKNOWN job and release only its owner lease before starting the broker again');
  }
  throw new Error(result.stderr || 'Global startup lease failed');
}

let stopping = false;

async function processJob(client, name) {
  const queued = path.join(root, 'requests', name);
  const output = path.join(root, 'responses', name);
  let job;
  let owner;
  let acquired = false;
  let claim;
  try {
    job = JSON.parse(fs.readFileSync(queued, 'utf8'));
    owner = job.owner;
    if (typeof owner !== 'string' || !owner.startsWith('/root/')) throw new Error('Canonical owner is required');
    if (!job.request || typeof job.request !== 'object' || Array.isArray(job.request)
      || Object.keys(job.request).sort().join(',') !== 'arguments,name'
      || typeof job.request.name !== 'string'
      || !job.request.arguments || typeof job.request.arguments !== 'object' || Array.isArray(job.request.arguments)) {
      throw new Error("Expected an MCP request object such as { name: 'figma_execute', arguments: { ... } }");
    }
    if (!allowed.has(job.request?.name)) throw new Error('Tool outside authorized workflow');
    if (job.request.name === 'figma_execute' && job.request.arguments?.fileKey !== primaryFileKey) {
      throw new Error('Execute requires exact writable Three Acts fileKey');
    }

    while (!acquired && !stopping) {
      const lease = lock('wait', owner);
      acquired = lease.acquired === true;
      if (lease.reason?.startsWith('already-held')) throw new Error('Do not acquire a manual lease before broker submission');
      if (!acquired && lease.exit !== 75) throw new Error(lease.stderr || 'Lease failed');
    }
    if (!acquired) throw new Error('Broker stopped before native execution');

    // The atomic rename is the durable no-replay boundary. Once claimed, a
    // missing completion record is always UNKNOWN and is never put back in queue.
    claim = claimQueuedJob(root, name);
    if (!claim) return;
    job = JSON.parse(fs.readFileSync(claim, 'utf8'));
    const result = await client.callTool(job.request);
    const summary = saveProof({
      owner,
      transport: 'shared-native-desktop',
      capturedAt: new Date().toISOString(),
      request: job.request,
      result,
    }, output);
    const status = summary.nativeFailure === true ? 'native_failure' : 'completed';
    writeJsonAtomic(`${output}.summary`, { ...summary, status, unknown: false });
    fs.rmSync(claim, { force: true });
  } catch (error) {
    if (claim && fs.existsSync(claim)) {
      try { quarantineClaim(root, claim); }
      catch (recoveryError) {
        console.error(`Could not persist UNKNOWN outcome for ${name}: ${recoveryError.message}`);
      }
    } else {
      // No native call was made, so this is a known broker rejection.
      try {
        saveProof({ status: 'rejected', owner, request: job?.request, brokerError: String(error) }, output);
        writeJsonAtomic(`${output}.summary`, {
          responseFile: output,
          status: 'rejected',
          isError: true,
          nativeSuccess: null,
          nativeFailure: null,
          images: [],
          preview: [String(error)],
        });
        fs.rmSync(queued, { force: true });
      } catch (writeError) {
        console.error(`Could not persist broker rejection for ${name}: ${writeError.message}`);
      }
    }
  } finally {
    if (acquired) lock('release', owner);
    else if (owner) lock('cancel', owner);
  }
  console.log(`Completed ${name}`);
}

export async function runBroker(packageRoot) {
  if (!packageRoot) throw new Error('Pass the installed figma-console-mcp package directory');
  prepareDirectories();

  const instanceId = crypto.randomUUID();
  const ownRecord = reservePid(instanceId);
  let client;
  let connected = false;
  let startupAcquired = false;
  const startupOwner = `/root/shared-desktop-broker-startup-${process.pid}`;
  process.on('SIGTERM', () => { stopping = true; });
  process.on('SIGINT', () => { stopping = true; });

  try {
    recoverInFlight(root);
    const sdk = path.resolve(packageRoot, '../@modelcontextprotocol/sdk/dist/esm/client');
    const { Client } = await import(pathToFileURL(path.join(sdk, 'index.js')).href);
    const { StdioClientTransport } = await import(pathToFileURL(path.join(sdk, 'stdio.js')).href);
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [path.join(packageRoot, 'dist/local.js')],
      env: process.env,
      stderr: 'pipe',
    });
    transport.stderr?.on('data', () => {});
    client = new Client({ name: 'three-acts-shared-desktop', version: '2.1.0' });
    await client.connect(transport);
    connected = true;
    writeJsonAtomic(path.join(root, 'tools.json'), await client.listTools());

    startupAcquired = await acquireGlobal(startupOwner);
    try {
      const output = path.join(root, 'startup-health.json');
      const deadline = Date.now() + startupHealthGraceMs;
      let health;
      while (true) {
        const result = await client.callTool({ name: 'figma_get_status', arguments: { probe: true } });
        health = parseDesktopStatus(result, primaryFileKey);
        const summary = saveProof({ result, health }, output);
        writeJsonAtomic(`${output}.summary`, {
          ...summary,
          status: health.healthy ? 'completed' : 'unhealthy',
          health,
          unknown: false,
        });
        if (health.healthy) break;
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
          throw new Error(`Native Desktop Bridge startup health check failed: ${health.reason}`);
        }
        await new Promise(resolve => setTimeout(resolve, Math.min(500, remaining)));
      }
    } finally {
      if (startupAcquired) {
        lock('release', startupOwner);
        startupAcquired = false;
      }
    }

    writeJsonAtomic(pidFile, { ...ownRecord, phase: 'ready', ready: true });
    console.log('Shared desktop broker started');
    while (!stopping) {
      const jobs = fs.readdirSync(path.join(root, 'requests')).filter(name => name.endsWith('.json')).sort();
      if (!jobs.length) { await new Promise(resolve => setTimeout(resolve, 100)); continue; }
      for (const name of jobs) {
        if (stopping) break;
        await processJob(client, name);
      }
    }
  } finally {
    if (startupAcquired) {
      try { lock('release', startupOwner); }
      catch (error) { console.error(`Could not release startup lease: ${error.message}`); }
    }
    if (client && connected) {
      try { await client.close(); }
      catch (error) { console.error(`Could not close native Desktop Bridge: ${error.message}`); }
    }
    removeOwnedPid(instanceId);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runBroker(process.argv[2]).catch(error => {
    console.error(`Shared desktop broker failed: ${error.message}`);
    process.exitCode = 1;
  });
}
