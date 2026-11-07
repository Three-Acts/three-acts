// Independent functional review (round 2), area 2: organization & bulk.
// Fixtures: "QA review bulk" Article categories (created via API, deleted at the end).
// Promotion uses a collection-scoped publish on article-categories ONLY after
// checking its queue holds nothing but the fixtures. No deploy request.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195' }, page.cmsAuditEnv || {}, { tag: 'review' });
  const out = '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-org-error-${name}.png` }).catch(() => {}); } };
  const stamp = Date.now();
  const catBase = `${env.api}/api/cms/collections/article-categories/records`;
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const grid = name => p.getByRole('grid', { name: `${name} table`, exact: true });
  const rowTitles = async name => (await grid(name).getByRole('row').evaluateAll(rows => rows.slice(1).map(r => r.querySelector('[role=gridcell]:not(:has([aria-hidden]))')?.textContent ?? r.querySelectorAll('[role=gridcell]')[0]?.textContent)));
  const firstCells = async name => grid(name).getByRole('row').evaluateAll(rows => rows.slice(1).map(r => { const cells = [...r.querySelectorAll('[role=gridcell]')]; const real = cells.filter(c => !c.querySelector('[aria-hidden="true"].grid')); return real.map(c => c.textContent.trim()); }));
  const choose = async (combo, option) => { await p.getByRole('combobox', { name: combo, exact: true }).click(); await p.getByRole('option', { name: option, exact: true }).click(); };
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('button', { name: 'Publish site', exact: true }).waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-review@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await grid('Articles').waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    // 1. Collection navigation: each sidebar entry opens its table with the API count.
    await step('navigation', async () => {
      const cols = (await api('GET', `${env.api}/api/cms/collections`)).data;
      const sidebar = await p.getByRole('complementary', { name: 'CMS collections' }).getByRole('button').allInnerTexts();
      note(`sidebar: ${sidebar.map(s => s.replace(/\s+/g, ' ')).join(' | ')}`);
      let ok = 0; const bad = [];
      for (const c of cols) {
        const btn = p.getByRole('complementary', { name: 'CMS collections' }).getByRole('button', { name: new RegExp(`^${c.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+\\d+$`, 'i') });
        if (!(await btn.count())) continue;
        await btn.click();
        await grid(c.label).waitFor({ timeout: 8000 });
        const total = (await api('GET', `${env.api}/api/cms/collections/${c.id}/records?limit=1000`)).data.total;
        const footer = await p.locator('main footer').first().innerText();
        const heading = await p.getByRole('heading', { level: 1 }).first().innerText();
        if (footer.includes(`${total} records`) && heading === c.label) ok++; else bad.push(`${c.label}: footer "${footer}" heading "${heading}" api ${total}`);
      }
      check(bad.length === 0 && ok >= 10, `${ok} sidebar collections open their own table with the API record count${bad.length ? ' — ' + bad.join('; ') : ''}`);
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await grid('Articles').waitFor();
      const headers2 = await grid('Articles').getByRole('columnheader').allInnerTexts();
      check(headers2.some(h => /^status$/i.test(h)), `article table shows a Status column (${headers2.join(', ')})`);
      const trunc = await grid('Articles').getByRole('row').evaluateAll(rows => rows.slice(1).map(r => { const c = r.querySelector('[role=gridcell]'); return c.scrollWidth > c.clientWidth + 1; }).filter(Boolean).length);
      const total = await grid('Articles').getByRole('row').count() - 1;
      note(`article titles visually truncated in the table at 1440px: ${trunc}/${total}`);
      const titleAttr = await grid('Articles').getByRole('row').nth(1).locator('[role=gridcell]').first().evaluate(c => c.getAttribute('title') || c.querySelector('[title]')?.getAttribute('title') || null);
      note(`truncated title cell exposes full text via title/tooltip: ${titleAttr ? 'yes' : 'no'}`);
      await p.screenshot({ path: `${out}/${env.tag}-org-articles-table.png` });
    });

    // 2. Search: matches, no results + recovery, clear.
    await step('search', async () => {
      const search = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await search.fill('field by field');
      await p.waitForTimeout(300);
      const hits = await firstCells('Articles');
      check(hits.length >= 2 && hits.every(r => /field by field/i.test(r[0])), `title search narrows to matching rows (${hits.map(r => r[0]).join(' | ')})`);
      check((await p.locator('main footer').first().innerText()).includes(`${hits.length} of`), `footer reports "N of total" (${await p.locator('main footer').first().innerText()})`);
      await search.fill('zz-qa-no-match-xyz');
      await p.waitForTimeout(300);
      const empty = await p.getByRole('main').innerText();
      check(/No articles match this view/i.test(empty) && await p.getByRole('button', { name: 'Clear search and filters', exact: true }).count() === 1, 'no-results state explains itself and offers Clear search and filters');
      await p.screenshot({ path: `${out}/${env.tag}-org-no-results.png` });
      await p.getByRole('button', { name: 'Clear search and filters', exact: true }).click();
      check(await search.inputValue() === '' && (await firstCells('Articles')).length === (await api('GET', `${env.api}/api/cms/collections/articles/records?limit=500`)).data.records.length, 'Clear search and filters restores the full list');
      // Search by the author NAME the table shows.
      await search.fill('Maya Rosenberg');
      await p.waitForTimeout(300);
      const byName = await firstCells('Articles');
      const apiCount = (await api('GET', `${env.api}/api/cms/collections/articles/records?limit=500`)).data.records.filter(r => r.values.author === 'maya-rosenberg').length;
      note(`search "Maya Rosenberg" (shown in Author column) → ${byName.length} rows; articles by maya-rosenberg: ${apiCount}`);
      check(byName.length === apiCount, 'searching the author name shown in the table finds that author’s articles');
      await search.fill('');
    });

    // 3. Status filter: every status, rows and counts match the API.
    await step('status-filter', async () => {
      const all = (await api('GET', `${env.api}/api/cms/collections/articles/records?limit=500`)).data.records;
      const labels = { published: 'Published', draft: 'Draft', queued_to_publish: 'Queued to publish', not_published: 'Unpublished' };
      for (const [status, label] of Object.entries(labels)) {
        await choose('Status', label);
        await p.waitForTimeout(200);
        const rows = await firstCells('Articles');
        const expected = all.filter(r => r.publishStatus === status).length;
        check(rows.length === expected && rows.every(r => r.some(cell => cell.startsWith(label) || cell.endsWith(label))), `Status = ${label}: ${rows.length} rows, all ${label} (API ${expected})`);
      }
      await choose('Status', 'All statuses');
    });

    // 4. Sort: assert the actual order.
    await step('sort', async () => {
      const all = (await api('GET', `${env.api}/api/cms/collections/articles/records?limit=500`)).data.records;
      await choose('Sort', 'Name A–Z');
      let names = (await firstCells('Articles')).map(r => r[0]);
      const sorted = [...names].sort(collator.compare);
      check(JSON.stringify(names) === JSON.stringify(sorted), `Name A–Z is in collated order (first: ${names.slice(0, 3).join(' | ')})`);
      await choose('Sort', 'Name Z–A');
      names = (await firstCells('Articles')).map(r => r[0]);
      check(JSON.stringify(names) === JSON.stringify([...sorted].reverse()) || JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => -collator.compare(a, b))), `Name Z–A is the reverse (first: ${names.slice(0, 2).join(' | ')})`);
      await choose('Sort', 'Newest created');
      names = (await firstCells('Articles')).map(r => r[0]);
      const byCreated = [...all].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map(r => r.values.title || 'Untitled');
      check(names.slice(0, 5).join('|') === byCreated.slice(0, 5).join('|'), `Newest created matches API createdAt order (first: ${names.slice(0, 2).join(' | ')})`);
      await choose('Sort', 'Recently modified');
      names = (await firstCells('Articles')).map(r => r[0]);
      const byModified = [...all].sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt)).map(r => r.values.title || 'Untitled');
      check(names.slice(0, 5).join('|') === byModified.slice(0, 5).join('|'), 'Recently modified matches API modifiedAt order');
      // Status filter + sort combine.
      await choose('Status', 'Published');
      await choose('Sort', 'Name A–Z');
      const combo = await firstCells('Articles');
      check(combo.every(r => r.includes('Published')) && JSON.stringify(combo.map(r => r[0])) === JSON.stringify(combo.map(r => r[0]).sort(collator.compare)), 'status filter and sort combine');
      await choose('Status', 'All statuses');
      await choose('Sort', 'Recently modified');
    });

    // 5. Bulk: queue, unpublish, delete with counts; mixed/invalid selection; hidden-selection clearing.
    await step('bulk', async () => {
      const queued = (await api('GET', `${catBase}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (queued.length) { note(`article-categories queue not empty (${queued.length}); skipping promotion`); }
      const mk = async (i, values) => { const r = await api('POST', catBase, { values }); created.push(r.data.id); return r.data; };
      const a = await mk(1, { name: `QA review bulk A ${stamp}`, slug: `qa-review-bulk-a-${stamp}`, description: 'QA bulk A' });
      const b = await mk(2, { name: `QA review bulk B ${stamp}`, slug: `qa-review-bulk-b-${stamp}`, description: 'QA bulk B' });
      const c = await mk(3, { name: `QA review bulk C ${stamp}`, slug: `qa-review-bulk-c-${stamp}`, description: 'QA bulk C' });
      const bad = await mk(4, { name: `QA review bulk invalid ${stamp}`, slug: '' });
      await p.reload();
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await grid('Article categories').waitFor();
      const search = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await search.fill(`QA review bulk`);
      await p.waitForTimeout(300);
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      const row = name => grid('Article categories').getByRole('row').filter({ hasText: name });
      // Mixed selection containing an invalid record → queue.
      for (const r of [a, bad]) await row(r.values.name).click();
      check((await p.getByText('2 Article categories selected', { exact: true }).count()) === 1, 'selection count is shown (2 Article categories selected)');
      await p.getByRole('button', { name: 'Update items', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
      await p.waitForTimeout(1200);
      const msgs = await p.locator('[role=alert], [role=status], [data-sonner-toast], li[role=status]').allInnerTexts();
      const statusA = (await api('GET', `${catBase}/${a.id}`)).data.publishStatus;
      note(`bulk queue with one invalid record → A status ${statusA}; messages ${JSON.stringify(msgs.filter(Boolean).map(s => s.replace(/\s+/g, ' ')))}`);
      check(statusA !== 'queued_to_publish', 'bulk queue with an invalid record refuses the batch (no partial queue)');
      check(msgs.some(m => /slug/i.test(m) && /required/i.test(m)), 'bulk refusal names the failing field');
      check(msgs.some(m => m.includes('invalid') || m.includes(bad.values.name)), 'bulk refusal names the failing record');
      await p.screenshot({ path: `${out}/${env.tag}-org-bulk-invalid.png` });
      // Deselect invalid, select A, B, C → queue (no confirmation expected; reversible).
      await row(bad.values.name).click();
      for (const r of [b, c]) await row(r.values.name).click();
      check((await p.getByText('3 Article categories selected', { exact: true }).count()) === 1, '3 selected');
      await p.getByRole('button', { name: 'Update items', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
      await p.waitForTimeout(1200);
      const st = await Promise.all([a, b, c].map(async r => (await api('GET', `${catBase}/${r.id}`)).data.publishStatus));
      check(st.every(s => s === 'queued_to_publish'), `bulk Queue to publish queues all 3 (${st.join(', ')})`);
      check((await grid('Article categories').getByRole('row').filter({ hasText: 'Queued to publish' }).count()) === 3, 'table shows the 3 as Queued to publish');
      // Promote ONLY the fixtures (collection-scoped, queue verified to be just ours).
      const queueNow = (await api('GET', `${catBase}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish').map(r => r.id);
      if (queueNow.length === 3 && [a, b, c].every(r => queueNow.includes(r.id))) {
        const pr = await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
        check(pr.ok && pr.data.published === 3, `collection-scoped promote of the 3 fixtures (${JSON.stringify(pr.data)})`);
        await p.reload();
        await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
        await search.fill('QA review bulk');
        await p.waitForTimeout(300);
        await p.getByRole('button', { name: 'Select', exact: true }).click();
        // Mixed: 2 live + 1 never published → Unpublish dialog count.
        for (const r of [a, b, bad]) await row(r.values.name).click();
        await p.getByRole('button', { name: 'Update items', exact: true }).click();
        await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
        const dlg = p.getByRole('alertdialog');
        await dlg.waitFor();
        const dlgText = await dlg.innerText();
        note(`bulk unpublish dialog (2 live + 1 never-published selected): ${JSON.stringify(dlgText)}`);
        check(/Unpublish 2 /.test(dlgText), 'unpublish confirmation counts only the items that are live');
        await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
        const pub1 = (await api('GET', `${env.api}/api/content/collections/article-categories/records`)).data.records.map(r => r.id);
        check([a, b].every(r => pub1.includes(r.id)), 'cancel keeps both on the public route');
        await p.getByRole('button', { name: 'Update items', exact: true }).click();
        await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
        await dlg.getByRole('button', { name: 'Unpublish', exact: true }).click();
        await p.waitForTimeout(1200);
        const pub2 = (await api('GET', `${env.api}/api/content/collections/article-categories/records`)).data.records.map(r => r.id);
        const sts = await Promise.all([a, b, bad].map(async r => (await api('GET', `${catBase}/${r.id}`)).data.publishStatus));
        check(![a, b].some(r => pub2.includes(r.id)) && pub2.includes(c.id), `confirmed bulk unpublish removes A and B from the public route, C stays live (${sts.join(', ')})`);
      } else note(`article-categories queue had other items (${queueNow.length}); promotion skipped`);
      // Hidden-selection clearing: select A, B (unpublished now) and C (live), then filter to Published.
      await p.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => {});
      note(`search box visible in selection mode: ${await p.getByRole('searchbox', { name: 'Search records', exact: true }).isVisible().catch(() => false)} (search kept: ${JSON.stringify(await search.inputValue().catch(() => 'n/a'))})`);
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      note(`search box visible in selection mode: ${await p.getByRole('searchbox', { name: 'Search records', exact: true }).isVisible().catch(() => false)}`);
      for (const r of [a, b, c]) await row(r.values.name).click();
      check((await p.getByText('3 Article categories selected', { exact: true }).count()) === 1, 'reselected 3');
      await choose('Status', 'Published');
      await p.waitForTimeout(400);
      const sel = await p.getByRole('toolbar', { name: 'Article categories actions' }).innerText();
      check(/^1 Article categories selected/.test(sel), `filtering to Published drops the 2 hidden selections (${sel.split('\n')[0]})`);
      await choose('Status', 'All statuses');
      await p.waitForTimeout(300);
      const sel2 = await p.getByRole('toolbar', { name: 'Article categories actions' }).innerText();
      note(`after returning to All statuses: ${sel2.split('\n')[0]} (hidden selections stay cleared)`);
      // Bulk delete with count confirmation.
      await p.getByRole('button', { name: 'Cancel', exact: true }).click();
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      for (const r of [a, b, c, bad]) await row(r.values.name).click();
      await p.getByRole('toolbar', { name: 'Article categories actions' }).getByRole('button', { name: 'Delete', exact: true }).click();
      const del = p.getByRole('alertdialog');
      await del.waitFor();
      const delText = await del.innerText();
      check(/Delete 4 records\?/.test(delText), `delete confirmation states the count (${JSON.stringify(delText)})`);
      note(`delete dialog mentions live items: ${/live|published|site/i.test(delText) ? 'yes' : 'no'}`);
      await del.getByRole('button', { name: 'Cancel', exact: true }).click();
      check((await api('GET', `${catBase}/${a.id}`)).ok, 'cancel deletes nothing');
      await p.getByRole('toolbar', { name: 'Article categories actions' }).getByRole('button', { name: 'Delete', exact: true }).click();
      await del.getByRole('button', { name: 'Delete', exact: true }).click();
      await p.waitForTimeout(1500);
      const left = (await api('GET', `${catBase}?limit=500`)).data.records.filter(r => String(r.values.name).includes(String(stamp)));
      check(left.length === 0, `bulk delete removed all 4 (${left.length} left)`);
      const pub3 = (await api('GET', `${env.api}/api/content/collections/article-categories/records`)).data.records.map(r => r.id);
      note(`after deleting a LIVE record (C), public route still lists it: ${pub3.includes(c.id)}`);
      await p.screenshot({ path: `${out}/${env.tag}-org-bulk-done.png` });
    });
    return { tag: env.tag, log };
  } finally {
    for (const id of created) await p.request.delete(`${catBase}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
