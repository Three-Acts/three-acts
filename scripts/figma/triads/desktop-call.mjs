import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { readBrokerHealth, writeJsonAtomic } from './broker-state.mjs';
import { nativeOutcome } from './proof.mjs';

const [owner, requestFile] = process.argv.slice(2);
if (!owner || !requestFile) throw new Error('Usage: desktop-call.mjs canonical-owner prepared-request.json');
if (!owner.startsWith('/root/')) throw new Error('Owner must be a canonical /root/... role name');

const request = JSON.parse(fs.readFileSync(requestFile, 'utf8'));
const expectedShape = "Expected an MCP request object such as { name: 'figma_execute', arguments: { ... } }; raw arguments are not accepted.";
if (!request || typeof request !== 'object' || Array.isArray(request)
  || Object.keys(request).sort().join(',') !== 'arguments,name'
  || typeof request.name !== 'string'
  || !request.arguments || typeof request.arguments !== 'object' || Array.isArray(request.arguments)) {
  throw new Error(expectedShape);
}
const allowed = new Set([
  'figma_get_status',
  'figma_list_open_files',
  'figma_search_components',
  'figma_execute',
  'figma_capture_screenshot',
]);
if (!allowed.has(request.name)) throw new Error('Tool outside the shared broker allowlist');
if (request.name === 'figma_execute' && request.arguments.fileKey !== 'KYhh7BX4OwVVbUPkaRwN7Z') {
  throw new Error('figma_execute requires the exact writable Three Acts fileKey');
}

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const root = path.join(repo, 'output/figma/.triad-runtime/desktop-broker');
const health = readBrokerHealth(root);
if (!health.healthy) throw new Error(`Shared broker is not healthy: ${health.reason}`);

const id = Date.now().toString().padStart(16, '0') + '-' + crypto.randomUUID();
const input = path.join(root, 'requests', id + '.json');
const output = path.join(root, 'responses', id + '.json');
writeJsonAtomic(input, { owner, request });
console.log(JSON.stringify({ queued: id, responseFile: output }));

const deadline = Date.now() + 15 * 60_000;
while (!fs.existsSync(output + '.summary')) {
  if (Date.now() > deadline) {
    throw new Error(`Response not complete; inspect ${output} and live Figma state before retrying a mutation`);
  }
  await new Promise(resolve => setTimeout(resolve, 100));
}
const summary = JSON.parse(fs.readFileSync(output + '.summary', 'utf8'));
let response;
try { response = JSON.parse(fs.readFileSync(output, 'utf8')); } catch {}
const legacyOutcome = nativeOutcome(response?.result);
const unknown = summary.status === 'unknown' || summary.unknown === true;
if (!unknown && typeof summary.nativeSuccess !== 'boolean' && typeof summary.nativeFailure !== 'boolean') {
  Object.assign(summary, legacyOutcome);
}
if (!summary.status) summary.status = summary.nativeFailure === true ? 'native_failure' : 'completed';
console.log(JSON.stringify(summary, null, 2));
if (unknown || summary.status === 'unknown') process.exitCode = 2;
else if (summary.status === 'rejected' || summary.isError === true || summary.nativeFailure === true) process.exitCode = 1;
