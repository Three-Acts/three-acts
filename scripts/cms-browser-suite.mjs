#!/usr/bin/env node
// Runs the CMS workflow audit's browser scripts headlessly against a running
// REST CMS + API, with the locally installed Chrome (playwright-core; no
// browser download). Each script is an `async page => …` expression that
// opens its own isolated context and returns or logs its PASS lines.
//
//   npm run test:browser                       # every script in the suite
//   npm run test:browser -- autosave status    # scripts whose name matches
//
// Env: CMS_URL (default http://localhost:5194), CMS_WORKSPACE (default "default"), CMS_SITE (default "main"),
// API_URL (http://localhost:5195),
// CHROME_CHANNEL (default "chrome"). Start the stack first, e.g. the API with
// CMS_DATA_BACKEND=file CMS_STORAGE_BACKEND=file CMS_AUTH_MODE=open and a
// disposable CMS_DATA_DIR, and the CMS with VITE_CMS_BACKEND=rest API_ORIGIN=….
// The scripts create and delete their own fixtures; never point this at
// production data.
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const suiteDir = process.env.CMS_BROWSER_SUITE_DIR
  ? resolve(process.env.CMS_BROWSER_SUITE_DIR)
  : new URL("../docs/reviews/cms-workflow-audit/round-2/browser/", import.meta.url).pathname;
// Every script is self-contained; article-workflow runs last because it
// promotes the articles queue.
const defaultSuite = [
  "never-dirty.js",
  "autosave.js",
  "status-validation.js",
  "publish-actions.js",
  "editor-layout.js",
  "editor-parts.js",
  "switch-integrity.js",
  "reference-replace.js",
  "focus.js",
  "small-screens.js",
  "settings-publish.js",
  "bulk-refusal.js",
  "compact-header.js",
  "compact-editing.js",
  "reference-slug.js",
  "keyboard-flows.js",
  "render-counts.js",
  "async-races.js",
  "settings-races.js",
  "unpublish.js",
  "publication.js",
  "article-workflow.js"
];

const filters = process.argv.slice(2);
const available = new Set((await readdir(suiteDir)).filter((name) => name.endsWith(".js")));
const suite = (filters.length ? [...available].sort() : defaultSuite).filter((name) => available.has(name) && (!filters.length || filters.some((filter) => name.includes(filter))));
if (!suite.length) throw new Error(`No browser scripts match: ${filters.join(", ") || suiteDir}`);
const workspace = encodeURIComponent(process.env.CMS_WORKSPACE ?? "default");
const site = encodeURIComponent(process.env.CMS_SITE ?? "main");
const cms = new URL(`/workspaces/${workspace}/${site}`, process.env.CMS_URL ?? "http://localhost:5194").toString();
const env = { cms, api: process.env.API_URL ?? "http://localhost:5195", tag: "suite", ...(process.env.CMS_AUDIT_OUT ? { out: resolve(process.env.CMS_AUDIT_OUT) } : {}) };

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome", headless: true });
const failures = [];

try {
  for (const name of suite) {
    const source = await readFile(join(suiteDir, name), "utf8");
    // Scripts are written for Playwright's run-code tool: one function expression.
    const run = (0, eval)(`(${source.trim().replace(/;\s*$/, "")})`);
    const context = await browser.newContext();
    const page = await context.newPage();
    page.cmsAuditEnv = env;
    const started = Date.now();
    try {
      const result = await run(page);
      const output = typeof result === "string" ? result : result?.results ?? result?.log ?? JSON.stringify(result ?? "", null, 2);
      const lines = Array.isArray(output) ? output.join("\n") : output;
      // Review scripts deliberately accumulate failures to expose every defect.
      // A resolved script with a FAIL line is still a failed verification.
      const failedChecks = String(lines).split(/\r?\n/).filter((line) => /^\s*FAIL\b/.test(line));
      if (failedChecks.length) {
        console.error(lines);
        throw new Error(`${failedChecks.length} failed assertion(s)`);
      }
      console.log(`\n✔ ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)\n${lines}`);
    } catch (error) {
      failures.push(name);
      console.error(`\n✖ ${name}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${suite.length - failures.length}/${suite.length} scripts passed${failures.length ? ` — failed: ${failures.join(", ")}` : ""}`);
process.exitCode = failures.length ? 1 : 0;
