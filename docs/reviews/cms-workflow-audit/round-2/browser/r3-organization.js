// Round-3 functional review (copied from final-organization.js, fixtures renamed; extra step at the end), area 2: organization & bulk.
// Fixtures: "QA r3 bulk" Article categories (API-created, deleted at the end).
// Promotion is a collection-scoped publish on article-categories, only after the
// script checks that its queue holds nothing but the fixtures. No deploy request.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-org-error-${name}.png` }).catch(() => {}); } };
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const catBase = col('article-categories');
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const all = async c => (await api('GET', `${col(c)}?limit=1000`)).data.records;
  const pub = async c => (await (await p.request.get(`${env.api}/api/content/collections/${c}/records?limit=500`)).json()).data.records;
  const grid = name => p.getByRole('grid', { name: `${name} table`, exact: true });
  const cells = async name => grid(name).getByRole('row').evaluateAll(rows => rows.slice(1).map(r => [...r.querySelectorAll('[role=gridcell]')].filter(c => !c.querySelector('[aria-hidden="true"].grid')).map(c => c.textContent.trim())));
  const ids = async name => grid(name).getByRole('row').evaluateAll(rows => rows.slice(1).map(r => r.getAttribute('data-record-id')));
  const choose = async (combo, option) => { await p.getByRole('combobox', { name: combo, exact: true }).click(); await p.getByRole('option', { name: option }).first().click({ timeout: 8000 }); await p.getByRole('listbox').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await p.waitForTimeout(250); };
  const search = () => p.getByRole('searchbox', { name: 'Search records', exact: true });
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await grid('Articles').waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const authors = await all('authors');
    const cats = await all('article-categories');

    // 1. Legibility: truncated titles reveal full text on hover; select labels; reference names.
    await step('legibility', async () => {
      const truncated = await grid('Articles').getByRole('row').evaluateAll(rows => rows.slice(1).map((r, i) => { const c = r.querySelector('[role=gridcell]'); return c.scrollWidth > c.clientWidth + 1 ? i + 1 : null; }).filter(Boolean));
      note(`article titles truncated at 1440 px: ${truncated.length}`);
      if (truncated.length) {
        const cell = grid('Articles').getByRole('row').nth(truncated[0]).getByRole('gridcell').first();
        await cell.hover();
        const t = await cell.getAttribute('title');
        check(Boolean(t) && t.length > 20, `hovering a truncated title exposes the full text (title="${t}")`);
      }
      await p.getByRole('button', { name: /^FAQs\s+\d+$/ }).click();
      await grid('FAQs').waitFor();
      const faqHead = await grid('FAQs').getByRole('columnheader').allInnerTexts();
      const faqRows = await cells('FAQs');
      const topicIdx = faqHead.findIndex(h => /topic/i.test(h));
      note(`FAQ columns ${faqHead.join(', ')}; topics shown: ${[...new Set(faqRows.map(r => r[topicIdx]))].join(', ')}`);
      check(topicIdx < 0 || faqRows.every(r => !/^[a-z]+(_[a-z]+)*$/.test(r[topicIdx] || 'X')), 'FAQ topic shows option labels, not raw values');
      await p.getByRole('button', { name: /^Products\s+\d+$/ }).click();
      await grid('Products').waitFor();
      const pHead = await grid('Products').getByRole('columnheader').allInnerTexts();
      const pRows = await cells('Products');
      const avIdx = pHead.findIndex(h => /availab/i.test(h));
      note(`Products columns ${pHead.join(', ')}; availability shown: ${[...new Set(pRows.map(r => r[avIdx]))].join(', ')}`);
      check(avIdx < 0 || pRows.every(r => !/_/.test(r[avIdx] || '')), 'product availability shows labels (no in_stock)');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await grid('Articles').waitFor();
    });

    // 2. Search: title, author name and category name shown in the table; no results recovery.
    await step('search', async () => {
      const arts = await all('articles');
      await search().fill('field by field');
      await p.waitForTimeout(300);
      const hits = await cells('Articles');
      check(hits.length >= 2 && hits.every(r => /field by field/i.test(r[0])), `title search narrows the list (${hits.length})`);
      check(/\d+ of \d+ records/.test(await p.getByRole('main').innerText()), 'the count says "N of total records"');
      const author = authors.find(a => arts.filter(r => r.values.author === a.values.slug).length >= 2);
      await search().fill(author.values.name);
      await p.waitForTimeout(300);
      const byAuthor = await ids('Articles');
      const expected = arts.filter(r => r.values.author === author.values.slug).map(r => r.id);
      check(byAuthor.length >= expected.length && expected.every(i => byAuthor.includes(i)), `searching the author name "${author.values.name}" finds all ${expected.length} of their articles (${byAuthor.length} rows)`);
      const cat = cats.find(c => arts.filter(r => r.values.category === c.values.slug).length >= 2);
      await search().fill(cat.values.name);
      await p.waitForTimeout(300);
      const byCat = await ids('Articles');
      const expCat = arts.filter(r => r.values.category === cat.values.slug).map(r => r.id);
      check(expCat.every(i => byCat.includes(i)), `searching the category name "${cat.values.name}" finds its ${expCat.length} articles (${byCat.length} rows)`);
      await search().fill('zz-qa-r3-no-match');
      await p.waitForTimeout(300);
      const empty = await p.getByRole('main').innerText();
      check(/No articles match/i.test(empty) && await p.getByRole('button', { name: 'Clear search and filters', exact: true }).count() === 1, 'no-results state explains itself and offers Clear search and filters');
      await p.screenshot({ path: `${out}/${env.tag}-org-no-results.png` });
      await p.getByRole('button', { name: 'Clear search and filters', exact: true }).click();
      await p.waitForTimeout(300);
      check(await search().inputValue() === '' && (await ids('Articles')).length === (await all('articles')).length, 'Clear restores the full list');
    });

    // 3. Status filter + Live marker.
    await step('status-filter', async () => {
      const arts = await all('articles');
      const labels = { published: 'Published', draft: 'Draft', queued_to_publish: 'Queued to publish', not_published: 'Unpublished' };
      await p.getByRole('combobox', { name: 'Status', exact: true }).click();
      await p.getByRole('option').first().waitFor();
      const opts = await p.getByRole('option').allInnerTexts();
      note(`status options: ${opts.map(o => o.replace(/\s+/g, ' ')).join(' | ')}`);
      await p.keyboard.press('Escape');
      await p.getByRole('listbox').waitFor({ state: 'detached' }).catch(() => {});
      for (const [status, label] of Object.entries(labels)) {
        await choose('Status', new RegExp(`^${label}`));
        const rowIds = await ids('Articles');
        const rows = await cells('Articles');
        const expected = arts.filter(r => r.publishStatus === status);
        const markerOk = rows.every((r, i) => {
          const rec = expected.find(e => e.id === rowIds[i]);
          const hasMarker = r.some(c => /Live version on the site/i.test(c));
          return rec && hasMarker === Boolean(rec.liveValues && (status === 'draft' || status === 'queued_to_publish'));
        });
        check(rowIds.length === expected.length && rows.every(r => r.some(c => c.startsWith(label))), `Status = ${label}: ${rowIds.length} rows, all ${label} (API ${expected.length})`);
        if (status === 'draft' || status === 'queued_to_publish') check(markerOk, `${label}: the Live marker appears exactly on rows that have a live version (${rows.filter(r => r.some(c => /Live version/i.test(c))).length}/${rows.length})`);
      }
      await choose('Status', 'All statuses');
      const pubMarkers = (await cells('Articles')).filter(r => r.some(c => c.startsWith('Published') && /Live version/.test(c))).length;
      check(pubMarkers === 0, 'Published rows carry no redundant Live marker');
      await p.screenshot({ path: `${out}/${env.tag}-org-live-marker.png` });
    });

    // 4. Sort.
    await step('sort', async () => {
      const arts = await all('articles');
      await choose('Sort', 'Name A–Z');
      let names = (await cells('Articles')).map(r => r[0]);
      const sorted = [...names].sort(collator.compare);
      check(JSON.stringify(names) === JSON.stringify(sorted), `Name A–Z is collated (${names.slice(0, 2).join(' | ')})`);
      await choose('Sort', 'Name Z–A');
      names = (await cells('Articles')).map(r => r[0]);
      check(JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => collator.compare(b, a))), 'Name Z–A is reversed');
      await choose('Sort', 'Newest created');
      let rowIds = await ids('Articles');
      const byCreated = [...arts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map(r => r.id);
      check(rowIds.slice(0, 8).join() === byCreated.slice(0, 8).join(), 'Newest created matches API createdAt order');
      await choose('Sort', 'Recently modified');
      rowIds = await ids('Articles');
      const byMod = [...arts].sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt)).map(r => r.id);
      check(rowIds.slice(0, 8).join() === byMod.slice(0, 8).join(), 'Recently modified matches API modifiedAt order');
      await choose('Status', /^Published/);
      await choose('Sort', 'Name A–Z');
      const combo = await cells('Articles');
      check(combo.every(r => r.some(c => c.startsWith('Published'))) && JSON.stringify(combo.map(r => r[0])) === JSON.stringify(combo.map(r => r[0]).sort(collator.compare)), 'status filter and sort combine');
      await choose('Status', 'All statuses');
      await choose('Sort', 'Recently modified');
    });

    // 5. Bulk: invalid queue refusal, partial "Queue the N others", unpublish counts, delete warnings.
    await step('bulk', async () => {
      const queuedBefore = (await all('article-categories')).filter(r => r.publishStatus === 'queued_to_publish');
      if (queuedBefore.length) { note(`article-categories queue not empty (${queuedBefore.length}); bulk promotion skipped`); }
      const mk = async values => { const r = await api('POST', catBase, { values }); created.push(r.data.id); return r.data; };
      const a = await mk({ name: `QA r3 bulk A ${stamp}`, slug: `qa-r3-bulk-a-${stamp}`, description: 'A' });
      const b = await mk({ name: `QA r3 bulk B ${stamp}`, slug: `qa-r3-bulk-b-${stamp}`, description: 'B' });
      const c = await mk({ name: `QA r3 bulk C ${stamp}`, slug: `qa-r3-bulk-c-${stamp}`, description: 'C' });
      const bad1 = await mk({ name: `QA r3 bulk bad1 ${stamp}`, slug: '' });
      const bad2 = await mk({ name: `QA r3 bulk bad2 ${stamp}`, slug: '' });
      await p.reload();
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await grid('Article categories').waitFor();
      await search().fill(`QA r3 bulk`);
      await p.waitForTimeout(300);
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      const row = r => p.locator(`[role="row"][data-record-id="${r.id}"]`);
      for (const r of [a, b, c, bad1, bad2]) await row(r).click();
      await p.getByRole('button', { name: 'Update items', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
      const banner = p.getByRole('alert').filter({ hasText: "Can't queue" });
      await banner.waitFor({ timeout: 8000 });
      const text = await banner.innerText();
      note(`bulk refusal banner: ${JSON.stringify(text)}`);
      check(/Can't queue 2 of 5/.test(text) && text.includes(bad1.values.name) && text.includes(bad2.values.name) && /slug/i.test(text), 'the refusal counts and names both invalid items with the reason');
      check(!text.includes(a.values.name), 'valid items are not listed as refused');
      const st0 = await Promise.all([a, b, c].map(async r => (await api('GET', `${catBase}/${r.id}`)).data.publishStatus));
      check(st0.every(s => s !== 'queued_to_publish'), 'nothing queued by the refused batch');
      await p.screenshot({ path: `${out}/${env.tag}-org-bulk-refusal.png` });
      await banner.getByRole('button', { name: 'Queue the 3 others', exact: true }).click();
      await p.waitForTimeout(1200);
      const st1 = await Promise.all([a, b, c, bad1, bad2].map(async r => (await api('GET', `${catBase}/${r.id}`)).data.publishStatus));
      check(st1.slice(0, 3).every(s => s === 'queued_to_publish') && st1.slice(3).every(s => s !== 'queued_to_publish'), `"Queue the 3 others" queued only the valid items (${st1.join(', ')})`);
      note(`selection after partial queue: ${JSON.stringify(await p.getByText(/\d+ selected/).first().innerText({ timeout: 2000 }).catch(() => 'none'))}`);
      // Promote only the fixtures.
      const queueNow = (await all('article-categories')).filter(r => r.publishStatus === 'queued_to_publish').map(r => r.id);
      if (queueNow.length === 3 && [a, b, c].every(r => queueNow.includes(r.id))) {
        const pr = await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
        check(pr.ok && pr.data.published === 3, `collection-scoped promote of the 3 fixtures (${JSON.stringify(pr.data)})`);
        await p.reload();
        await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
        await search().fill('QA r3 bulk');
        await p.waitForTimeout(300);
        await p.getByRole('button', { name: 'Select', exact: true }).click();
        // Unpublish counts: 2 live + 1 never published.
        for (const r of [a, b, bad1]) await row(r).click();
        await p.getByRole('button', { name: 'Update items', exact: true }).click();
        await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
        const dlg = p.getByRole('alertdialog');
        await dlg.waitFor();
        const dlgText = await dlg.innerText();
        note(`bulk unpublish dialog: ${JSON.stringify(dlgText)}`);
        check(/Unpublish 2 live items\?/.test(dlgText) && /Only the 2 live items of the 3 selected change/.test(dlgText), 'unpublish counts only live items and says the others are left as they are');
        await dlg.getByRole('button', { name: 'Unpublish', exact: true }).click();
        await p.waitForTimeout(1200);
        const sts = await Promise.all([a, b, bad1].map(async r => (await api('GET', `${catBase}/${r.id}`)).data.publishStatus));
        const live = (await pub('article-categories')).map(r => r.id);
        check(sts[0] === 'not_published' && sts[1] === 'not_published' && sts[2] === 'not_published' && !live.includes(a.id) && !live.includes(b.id) && live.includes(c.id), `unpublish took A and B off the public route; C stays live (${sts.join(', ')})`);
        // Delete warnings: C live + A + bad2.
        if (!(await p.getByRole('button', { name: 'Select', exact: true }).isVisible())) await p.getByRole('button', { name: 'Cancel', exact: true }).click({ timeout: 3000 }).catch(() => {});
        await p.getByRole('button', { name: 'Select', exact: true }).click();
        for (const r of [a, c, bad2]) await row(r).click();
        await p.getByRole('main').getByRole('button', { name: 'Delete', exact: true }).first().click();
        const del = p.getByRole('alertdialog');
        await del.waitFor();
        const delText = await del.innerText();
        note(`bulk delete dialog (1 live of 3): ${JSON.stringify(delText)}`);
        check(/Delete 3 records\?/.test(delText) && /1 of the 3 selected are live on the site/.test(delText) && /Unpublish instead/.test(delText), 'bulk delete states how many are live and points to Unpublish');
        await p.screenshot({ path: `${out}/${env.tag}-org-bulk-delete-live.png` });
        await del.getByRole('button', { name: 'Cancel', exact: true }).click();
        check((await api('GET', `${catBase}/${c.id}`)).ok, 'Cancel deletes nothing');
        await p.getByRole('main').getByRole('button', { name: 'Delete', exact: true }).first().click();
        await del.getByRole('button', { name: 'Delete', exact: true }).click();
        await p.waitForTimeout(1500);
        const left = (await all('article-categories')).filter(r => [a, c, bad2].some(x => x.id === r.id));
        check(left.length === 0, `bulk delete removed all 3 (${left.length} left)`);
        const stillPublic = (await pub('article-categories')).some(r => r.id === c.id);
        note(`after deleting a LIVE record, the public content route still lists it: ${stillPublic} (no publish run)`);
      } else note(`article-categories queue holds others (${queueNow.length}); promotion skipped`);
      // Hidden selection clearing.
    });

    // r3: the refused names in the bulk banner open the item, where the refused field is shown.
    await step('refusal-links', async () => {
      const mk = async values => { const r = await api('POST', catBase, { values }); created.push(r.data.id); return r.data; };
      const ok = await mk({ name: `QA r3 link ok ${stamp}`, slug: `qa-r3-link-ok-${stamp}`, description: 'ok' });
      const bad = await mk({ name: `QA r3 link bad ${stamp}`, slug: '' });
      await p.reload();
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await grid('Article categories').waitFor();
      await search().fill('QA r3 link');
      await p.waitForTimeout(300);
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      for (const r of [ok, bad]) await p.locator(`[role="row"][data-record-id="${r.id}"]`).click();
      await p.getByRole('button', { name: 'Update items', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
      const banner = p.getByRole('alert').filter({ hasText: "Can't queue" });
      await banner.waitFor({ timeout: 8000 });
      await banner.getByRole('button', { name: `“${bad.values.name}”`, exact: true }).click();
      await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor({ timeout: 8000 });
      await p.waitForTimeout(600);
      const heading = await p.locator('[data-record-heading]').innerText().catch(() => '');
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      const slugInvalid = await p.getByRole('textbox', { name: 'Slug', exact: true }).getAttribute('aria-invalid');
      note(`refused name opened: heading ${JSON.stringify(heading)}; inline ${JSON.stringify(inline)}; slug aria-invalid ${slugInvalid}`);
      check(heading.includes(bad.values.name), 'the refused name in the banner opens that item');
      check(inline.some(t => /slug/i.test(t)) || slugInvalid === 'true', 'the opened item shows which field was refused');
      await p.screenshot({ path: `${out}/${env.tag}-org-refusal-link-opened.png` });
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.getByRole('grid').first().waitFor();
      check((await api('GET', `${catBase}/${ok.id}`)).data.publishStatus !== 'queued_to_publish', 'following the link queued nothing');
    });
    return { log };
  } finally {
    for (const id of created) await p.request.delete(`${catBase}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
