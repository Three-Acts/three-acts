// Independent functional review (round 2), area 5: import / export.
// Exports go to output/playwright/cms-audit-r2/review-functional/. Imported
// fixtures are prefixed "QA review import" and deleted at the end.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195' }, page.cmsAuditEnv || {}, { tag: 'review' });
  const out = '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-io-error-${name}.png` }).catch(() => {}); } };
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const all = async c => (await api('GET', `${col(c)}?limit=500`)).data.records;
  // Minimal RFC 4180 parser (quotes, doubled quotes, CR/LF inside quotes).
  const parseCsv = text => {
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  };
  const download = async click => {
    const [d] = await Promise.all([p.waitForEvent('download'), click()]);
    const path = `${out}/${env.tag}-${d.suggestedFilename()}`;
    await d.saveAs(path);
    const text = await (await d.createReadStream()).toArray().then(chunks => Buffer.concat(chunks).toString('utf8'));
    return { name: d.suggestedFilename(), path, text };
  };
  const openImport = async () => { await p.getByRole('button', { name: 'Import', exact: true }).click(); await p.getByRole('dialog').waitFor(); };
  const loadCsv = async (name, csv) => { await p.getByLabel('Choose CSV file', { exact: true }).setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(500); };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('button', { name: 'Publish site', exact: true }).waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-review@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid', { name: 'Articles table' }).waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const articles = await all('articles');
    let exportedRows;

    // 1. Export view: every visible record, rich-text body cells exact.
    await step('export-view', async () => {
      const search = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await search.fill('field by field');
      await p.waitForTimeout(300);
      const visible = await p.getByRole('grid', { name: 'Articles table' }).getByRole('row').count() - 1;
      const f = await download(() => p.getByRole('button', { name: 'Export view', exact: true }).click());
      const rows = parseCsv(f.text.replace(/^﻿/, ''));
      const [head, ...body] = rows.filter(r => r.length > 1);
      note(`export view file ${f.name}: ${body.length} rows; header ${head.join(',')}`);
      check(body.length === visible, `Export view exports exactly the ${visible} filtered rows`);
      exportedRows = body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
      const mismatches = exportedRows.filter(r => { const a = articles.find(x => x.id === r.id); return !a || a.values.body !== r.body || a.values.title !== r.title; });
      const richest = exportedRows.reduce((m, r) => (String(r.body).length > String(m.body).length ? r : m), exportedRows[0]);
      note(`sample body cell (first 200 chars): ${JSON.stringify(String(richest.body).slice(0, 200))}`);
      check(mismatches.length === 0 && exportedRows.every(r => /\n/.test(r.body)), 'rich-text body cells equal the stored Markdown exactly (multiline, quoted)');
      await search.fill('');
    });

    // 2. Selected export.
    await step('export-selected', async () => {
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      const rows = p.getByRole('grid', { name: 'Articles table' }).getByRole('row');
      await rows.nth(1).click(); await rows.nth(3).click();
      const want = await Promise.all([1, 3].map(i => rows.nth(i).getAttribute('data-record-id')));
      const f = await download(() => p.getByRole('toolbar', { name: 'Articles actions' }).getByRole('button', { name: 'Export', exact: true }).click());
      const parsed = parseCsv(f.text.replace(/^﻿/, '')).filter(r => r.length > 1);
      const ids = parsed.slice(1).map(r => r[0]);
      check(ids.length === 2 && want.every(id => ids.includes(id)), `selected export has exactly the 2 selected records (${f.name})`);
      await p.getByRole('button', { name: 'Cancel', exact: true }).click();
    });

    // 3. Import: Markdown body, quoted comma, multiline; then reopen and check the editor.
    const title = `QA review import ${stamp}`;
    const slug = `qa-review-import-${stamp}`;
    const md = `Intro with **bold**, *italic* and \`code\`.\n\n## Imported heading\n\n- first, with a comma\n- second\n\n1. one\n2. two\n\n> quoted line\n\nSee [the docs](https://threeacts.dev/docs).`;
    const q = s => `"${String(s).replace(/"/g, '""')}"`;
    await step('import-valid', async () => {
      const csv = ['title,slug,excerpt,body,author,category,tags,publishedAt,featured',
        [q(title), slug, q('An excerpt, with a comma\nand a second line'), q(md), 'maya-rosenberg', 'guides', q('csv, import'), '2026-11-06T09:00', 'yes'].join(',')].join('\n');
      await openImport();
      await loadCsv('qa-import.csv', csv);
      const dlg = p.getByRole('dialog');
      const text = await dlg.innerText();
      note(`import dialog: ${JSON.stringify(text.replace(/\s+/g, ' ').slice(0, 500))}`);
      check(/Creates 1 new unpublished record/.test(text), 'preview states it creates 1 new unpublished record');
      check(await p.getByRole('region', { name: 'Import preview' }).count() === 1, 'a preview region is shown');
      await p.screenshot({ path: `${out}/${env.tag}-io-import-preview.png` });
      await p.getByRole('button', { name: 'Import 1 row', exact: true }).click();
      await dlg.waitFor({ state: 'hidden', timeout: 10000 });
      const rec = (await all('articles')).find(r => r.values.slug === slug);
      check(Boolean(rec) && rec.publishStatus === 'not_published', 'import created the record as unpublished');
      check(rec.values.body === md, 'imported body equals the CSV cell exactly');
      check(rec.values.excerpt === 'An excerpt, with a comma\nand a second line', 'quoted comma + multiline excerpt preserved');
      check(rec.values.tags === 'csv, import' && rec.values.featured === true && rec.values.author === 'maya-rosenberg', `tags/boolean/reference imported (${rec.values.tags}, ${rec.values.featured})`);
      note(`readingTime after import: ${rec.values.readingTime}`);
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      const ed = p.locator('[contenteditable="true"]').first();
      await ed.locator('h2').waitFor();
      check(await ed.locator('h2').innerText() === 'Imported heading' && await ed.locator('strong').count() === 1 && await ed.locator('em').count() === 1 && await ed.locator('code').count() === 1 && await ed.locator('ul li').count() === 2 && await ed.locator('ol li').count() === 2 && await ed.locator('blockquote').count() === 1 && await ed.locator('a[href="https://threeacts.dev/docs"]').count() === 1, 'reopened import renders heading, bold, italic, code, both lists, quote and link');
      const writes = []; p.on('request', r => { if (r.method() === 'PUT') writes.push(r.url()); });
      await p.waitForTimeout(2000);
      check(writes.length === 0, 'opening the imported record writes nothing');
      await p.screenshot({ path: `${out}/${env.tag}-io-imported-editor.png` });
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 4. Round trip: export the imported record, change the slug/title, re-import → identical body.
    await step('round-trip', async () => {
      const search = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await search.fill(title);
      await p.waitForTimeout(300);
      const f = await download(() => p.getByRole('button', { name: 'Export view', exact: true }).click());
      await search.fill('');
      const rows = parseCsv(f.text.replace(/^﻿/, '')).filter(r => r.length > 1);
      const head = rows[0]; const row = rows[1];
      row[head.indexOf('slug')] = `${slug}-rt`;
      row[head.indexOf('title')] = `${title} RT`;
      const csv = [head.map(q).join(','), row.map(q).join(',')].join('\n');
      await openImport();
      await loadCsv('qa-roundtrip.csv', csv);
      const text = await p.getByRole('dialog').innerText();
      check(/IDs, publish status and read-only fields are ignored/.test(text), 'an exported file is accepted; ids/status are explicitly ignored');
      const issues = await p.getByRole('dialog').getByRole('alert').allInnerTexts();
      check(issues.length === 0, `re-importing an export shows no issues (${issues.join(' | ')})`);
      await p.getByRole('button', { name: 'Import 1 row', exact: true }).click();
      await p.getByRole('dialog').waitFor({ state: 'hidden', timeout: 10000 });
      const both = (await all('articles')).filter(r => [slug, `${slug}-rt`].includes(r.values.slug));
      const [a, b] = [both.find(r => r.values.slug === slug), both.find(r => r.values.slug === `${slug}-rt`)];
      check(a && b && a.values.body === b.values.body && a.values.excerpt === b.values.excerpt && a.values.tags === b.values.tags && a.values.publishedAt === b.values.publishedAt, 'export → import round trip keeps body, excerpt, tags and date identical');
    });

    // 5. Row-level errors: bad number, bad date, bad boolean, duplicate slug in file, slug already in use.
    await step('row-errors', async () => {
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await p.getByRole('grid', { name: 'Article categories table' }).waitFor();
      const csv = `name,slug,sortOrder,description\nQA review import good ${stamp},qa-review-import-good-${stamp},3,"Line one\nLine two, with comma"\nQA review import badnum ${stamp},qa-review-import-badnum-${stamp},not-a-number,x\nQA review import dupe ${stamp},qa-review-import-good-${stamp},4,y`;
      await openImport();
      await loadCsv('qa-errors.csv', csv);
      const dlg = p.getByRole('dialog');
      const alerts = await dlg.getByRole('alert').allInnerTexts();
      const all2 = await dlg.innerText();
      note(`category import issues: ${JSON.stringify(alerts)}`);
      check(/Row 3/.test(all2) && /Sort order/i.test(all2), 'bad number reported with its row and field');
      check(/Row 4/.test(all2) && /duplicates row 2/i.test(all2), 'in-file duplicate slug reported with its row');
      const importBtn = dlg.getByRole('button', { name: /^Import \d+ rows?$/ });
      note(`import button: "${await importBtn.innerText()}" disabled=${await importBtn.isDisabled()}`);
      check(await importBtn.isDisabled(), 'import is blocked while any row is invalid');
      await p.screenshot({ path: `${out}/${env.tag}-io-row-errors.png` });
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const csv2 = `title,slug,excerpt,body,publishedAt,featured\nQA review import baddate ${stamp},qa-review-import-baddate-${stamp},e,b,31/31/2026,maybe\nQA review import taken ${stamp},${articles[0].values.slug},e,b,2026-11-06T09:00,no`;
      await openImport();
      await loadCsv('qa-errors2.csv', csv2);
      const t2 = await dlg.innerText();
      note(`article import issues: ${JSON.stringify((await dlg.getByRole('alert').allInnerTexts()))}`);
      check(/Row 2/.test(t2) && /Published at/i.test(t2), 'bad date reported with its row and field');
      check(/Row 2/.test(t2) && /Featured/i.test(t2), 'bad boolean reported with its row and field');
      const preflagged = /Row 3/.test(t2) && /Slug/i.test(t2);
      note(`slug already used by an existing record flagged in preview: ${preflagged}`);
      // Map out the bad columns and try the existing-slug row alone.
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      await openImport();
      await loadCsv('qa-taken.csv', `title,slug,excerpt,body\nQA review import taken ${stamp},${articles[0].values.slug},e,b`);
      const btn = dlg.getByRole('button', { name: 'Import 1 row', exact: true });
      if (await btn.isEnabled()) {
        await btn.click();
        await p.waitForTimeout(1500);
        const err = (await dlg.innerText()).replace(/\s+/g, ' ');
        note(`server-side refusal for a slug already in use: ${JSON.stringify(err.match(/[^.]*unique[^.]*\.[^.]*\./i)?.[0] || err.slice(0, 300))}`);
        check(/Row 2|row 1/i.test(err) && /Slug/.test(err), 'slug clash with an existing record is reported against its row');
        check(!(await all('articles')).some(r => r.values.title === `QA review import taken ${stamp}`), 'nothing was created by the refused import');
        await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      } else note('existing-slug row blocked already in preview');
    });
    return { tag: env.tag, log };
  } finally {
    for (const c of ['articles', 'article-categories']) {
      for (const r of (await all(c).catch(() => []))) if (JSON.stringify(r.values).includes(String(stamp))) await p.request.delete(`${col(c)}/${r.id}`, { headers }).catch(() => {});
    }
    await ctx.close();
  }
}
