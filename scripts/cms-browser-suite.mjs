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
// CHROME_CHANNEL (default "chrome"), CMS_AUDIT_OUT (screenshots, and the last
// page of a failed script under failures/). Start the stack first, e.g. the API with
// CMS_DATA_BACKEND=file CMS_STORAGE_BACKEND=file CMS_AUTH_MODE=open and a
// disposable CMS_DATA_DIR, and the CMS with VITE_CMS_BACKEND=rest API_ORIGIN=….
// CI does exactly this (.github/workflows/ci.yml, "Browser suite").
// The scripts create and delete their own fixtures; never point this at
// production data.
//
// Scripts sign in and move around a site with the helpers in
// cms-browser-helpers.mjs, which arrive on their env (env.signIn and friends).
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { cmsHelpers } from "./cms-browser-helpers.mjs";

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
  "minimum-width.js",
  "settings-publish.js",
  "bulk-refusal.js",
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
const env = { cms, api: process.env.API_URL ?? "http://localhost:5195", tag: "suite", ...(process.env.CMS_AUDIT_OUT ? { out: resolve(process.env.CMS_AUDIT_OUT) } : {}), ...cmsHelpers({ cms }) };

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? "chrome", headless: true });
const failures = [];

// Scripts open (and close) their own contexts, so the page a failure left
// behind is gone by the time the error reaches us. Every context a script
// opens takes a last screenshot of its pages as it closes; a failed script's
// shots are written to <CMS_AUDIT_OUT>/failures/.
const openContext = browser.newContext.bind(browser);
let lastFrames = [];
browser.newContext = async (...args) => {
  const context = await openContext(...args);
  const close = context.close.bind(context);
  context.close = async (...closeArgs) => {
    for (const page of context.pages()) {
      if (page.isClosed()) continue;
      const shot = await page.screenshot({ timeout: 5000 }).catch(() => undefined);
      lastFrames.push({ url: page.url(), shot });
    }
    return close(...closeArgs);
  };
  return context;
};
const keepFrames = async (name, frames) => {
  if (!env.out) return frames.map(({ url }) => `  last page: ${url}`);
  const dir = join(env.out, "failures");
  await mkdir(dir, { recursive: true });
  return Promise.all(frames.map(async ({ url, shot }, index) => {
    const file = join(dir, `${name.replace(/\.js$/, "")}-${index + 1}.png`);
    if (shot) await writeFile(file, shot);
    return `  last page: ${url}${shot ? ` (${file})` : ""}`;
  }));
};

try {
  for (const name of suite) {
    const source = await readFile(join(suiteDir, name), "utf8");
    // Scripts are written for Playwright's run-code tool: one function expression.
    // Only the end is trimmed, so error positions are the file's own line numbers.
    const run = (0, eval)(`(${source.trimEnd().replace(/;$/, "")})`);
    lastFrames = [];
    // The runner's own page only hands env over; it needs no last frame.
    const context = await openContext();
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
      const line = error instanceof Error ? error.stack?.match(/<anonymous>:(\d+):\d+/)?.[1] : undefined;
      console.error(`\n✖ ${name}${line ? `:${line}` : ""}: ${error instanceof Error ? error.message : String(error)}`);
      for (const frame of await keepFrames(name, lastFrames)) console.error(frame);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}

console.log(`\n${suite.length - failures.length}/${suite.length} scripts passed${failures.length ? ` — failed: ${failures.join(", ")}` : ""}`);
process.exitCode = failures.length ? 1 : 0;
