// Run from repository root after article-workflow.js and an API-backed web build.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const slug = (await readdir('apps/web/dist/blog'))
  .filter(name => name.startsWith('formatting-workflow-'))
  .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
assert.ok(slug, 'published article fixture has a static route');
const file = `apps/web/dist/blog/${slug}/index.html`;
const html = await readFile(file, 'utf8');
const checks = {
  bold: /<strong[^>]*>bold words<\/strong>/.test(html),
  italic: /<em[^>]*>emphasis<\/em>/.test(html),
  code: /<code[^>]*>inline code<\/code>/.test(html),
  heading: /<h2[^>]*>Section heading<\/h2>/.test(html),
  list: /<li[^>]*>first item<\/li>/.test(html) && /<li[^>]*>second item<\/li>/.test(html),
  quote: /<blockquote[^>]*>[\s\S]*?A quoted line[\s\S]*?<\/blockquote>/.test(html),
  safeLink: /<a[^>]*href="https:\/\/threeacts.dev\/docs"[^>]*rel="noopener noreferrer"[^>]*>Read the docs<\/a>/.test(html),
  noUnsafeLink: !html.includes('href="javascript:'),
  alt: html.includes('alt="A green test cover"'),
  literalUnderscores: html.includes('snake_case_names'),
};
for (const [name, passed] of Object.entries(checks)) assert.ok(passed, name);
await writeFile('output/playwright/cms-audit-r3/public-build-results.json', JSON.stringify({ file, checks }, null, 2));
console.log(`${Object.keys(checks).length} public build assertions passed: ${file}`);
