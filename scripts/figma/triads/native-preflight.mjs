#!/usr/bin/env node
// Offline preflight for a prepared shared-broker request. This does not call Figma.
import fs from 'node:fs';
import path from 'node:path';

const [requestPath, reportPath] = process.argv.slice(2);
if (!requestPath) {
  console.error('Usage: node scripts/figma/triads/native-preflight.mjs REQUEST.json [REPORT.json]');
  process.exit(2);
}

const issues = [];
const warnings = [];
let request;
let parsed = false;
try {
  request = JSON.parse(fs.readFileSync(requestPath, 'utf8'));
  parsed = true;
} catch (error) {
  issues.push(`Request JSON is invalid: ${error.message}`);
}

if (parsed) {
  if (!request || typeof request !== 'object' || Array.isArray(request)
    || Object.keys(request).sort().join(',') !== 'arguments,name'
    || typeof request.name !== 'string'
    || !request.arguments || typeof request.arguments !== 'object' || Array.isArray(request.arguments)) {
    issues.push('Request must be the complete MCP envelope {"name":"figma_execute","arguments":{...}}.');
  } else if (request.name === 'figma_execute') {
    const code = request.arguments.code;
    if (typeof code !== 'string' || !code.trim()) issues.push('figma_execute requires non-empty arguments.code.');
    else {
      if (request.arguments.fileKey !== 'KYhh7BX4OwVVbUPkaRwN7Z') {
        issues.push('figma_execute must target the primary Three Acts file key.');
      }
      if (/__[A-Z][A-Z0-9_]*__|<\s*(?:NODE|PAGE|FILE|VARIABLE|COMPONENT)[-_ ]?ID\s*>/i.test(code)) {
        issues.push('Unresolved ID placeholder remains in native code.');
      }
      if (/\.mainComponent\b/.test(code)) {
        issues.push('Use await instance.getMainComponentAsync(), not the deprecated/synchronous .mainComponent getter.');
      }
      if (/\.setBoundVariable\s*\(\s*['"](?:fills|strokes)['"]/.test(code)) {
        issues.push('Color aliases must be bound on each fill/stroke Paint.boundVariables.color, not setBoundVariable("fills"/"strokes", ...).');
      }
      if (/\b(?:figma|node)\.(?:createAutoLayout|query|set)\s*\(/.test(code)) {
        issues.push('Use standard Figma Plugin API calls (createFrame/layoutMode/findAll/explicit assignments), not convenience helpers.');
      }
      if (/layoutSizing(?:Horizontal|Vertical)\s*=\s*['"]FILL['"]/.test(code)
        && !/(?:appendChild|insertChild)\s*\(/.test(code)) {
        warnings.push('FILL sizing appears without an attach call in this script; confirm the node is already an Auto Layout child before assigning FILL.');
      }
      if (/componentPropertyDefinitions/.test(code)
        && !/(?:COMPONENT_SET|COMPONENT)/.test(code)) {
        warnings.push('Before reading componentPropertyDefinitions, resolve the node and assert it is a COMPONENT_SET or standalone COMPONENT; never read it from a variant/instance.');
      }
      try {
        const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
        new AsyncFunction(code);
      } catch (error) {
        issues.push(`JavaScript syntax preflight failed: ${error.message}`);
      }
    }
  }
}

const report = {
  requestFile: path.resolve(requestPath),
  checkedAt: new Date().toISOString(),
  status: issues.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS',
  issues,
  warnings,
  nativeExecutionRequired: true,
  note: 'Offline syntax/pattern checks do not prove Figma API support or native success. Run only through the shared broker and inspect the full native response.',
};
if (reportPath) {
  const destination = path.resolve(reportPath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const temporary = `${destination}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporary, destination);
}
console.log(JSON.stringify(report, null, 2));
if (issues.length) process.exitCode = 1;
