// Final functional review (round 2): exploratory checks for new defects.
// - deleting an author that articles still reference;
// - changing the slug of a referenced (never-live) author: do references follow?
// - import preview with an unknown reference value;
// - Revert to live while an autosave is pending;
// - publish preflight: a queued record made invalid behind the queue's back.
// Fixtures are "QA final extra" and deleted at the end. Promotion is
// collection-scoped and only when the queue holds nothing but the fixture.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'final' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-final';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-extra-error-${name}.png` }).catch(() => {}); } };
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const pub = async c => (await (await p.request.get(`${env.api}/api/content/collections/${c}/records?limit=500`)).json()).data.records;
  const openIn = async (sidebar, name) => {
    await p.getByRole('button', { name: new RegExp(`^${sidebar}\\s+\\d+$`) }).click();
    await p.getByRole('grid').first().waitFor();
    const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
    if (await s.isVisible().catch(() => false)) { await s.fill(name); await p.waitForTimeout(300); }
    await p.getByRole('gridcell', { name, exact: true }).click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(400);
  };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-final@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const auName = `QA final extra author ${stamp}`;
    const auSlug = `qa-final-extra-author-${stamp}`;
    const au = (await api('POST', col('authors'), { values: { name: auName, slug: auSlug, bio: 'Bio.' } })).data;
    created.push(['authors', au.id]);
    const artTitle = `QA final extra article ${stamp}`;
    const art = (await api('POST', col('articles'), { values: { title: artTitle, slug: `qa-final-extra-${stamp}`, excerpt: 'E.', body: 'B.', author: auSlug } })).data;
    created.push(['articles', art.id]);
    await p.reload();
    await p.getByRole('grid').first().waitFor();

    // 1. Rename a referenced author's slug.
    await step('rename-referenced-slug', async () => {
      await openIn('Authors', auName);
      const slug = p.getByRole('textbox', { name: 'Slug', exact: true });
      await slug.fill(`${auSlug}-renamed`);
      await p.waitForTimeout(300);
      const hints = (await p.getByRole('main').innerText()).match(/[^\n]*(referenc|article|used by|link)[^\n]*/gi) || [];
      note(`hints while renaming a referenced author slug: ${JSON.stringify(hints.slice(0, 4))}`);
      await statusIs('Saved');
      await p.waitForTimeout(800);
      const a = await rec('articles', art.id);
      note(`article author after renaming the author slug: ${a.values.author}`);
      check(a.values.author === `${auSlug}-renamed` || hints.some(h => /referenc|used by/i.test(h)), 'renaming a referenced slug either updates references or warns that N records use it');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await openIn('Articles', artTitle);
      const authorText = await p.getByRole('combobox', { name: 'Author', exact: true }).innerText();
      note(`article editor author after rename: ${JSON.stringify(authorText.trim())}`);
      await p.screenshot({ path: `${out}/${env.tag}-extra-renamed-reference.png` });
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      // Put it back so the delete check below has a live reference again.
      const cur = await rec('authors', au.id);
      await api('PUT', `${col('authors')}/${au.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, slug: auSlug } } });
    });

    // 2. Delete an author that an article references.
    await step('delete-referenced', async () => {
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      await openIn('Authors', auName);
      await p.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
      const del = p.getByRole('alertdialog');
      await del.waitFor();
      const t = await del.innerText();
      note(`delete dialog for a referenced author: ${JSON.stringify(t)}`);
      check(/referenc|used by|article/i.test(t), 'deleting a record that others reference says how many records use it');
      await del.getByRole('button', { name: 'Cancel', exact: true }).click();
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 3. Import preview with an unknown reference.
    await step('import-unknown-reference', async () => {
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.getByRole('button', { name: 'Import', exact: true }).click();
      const dlg = p.getByRole('dialog', { name: /^Import into/ });
      await dlg.waitFor();
      await p.getByLabel('Choose CSV file', { exact: true }).setInputFiles({ name: 'qa-final-unknown-ref.csv', mimeType: 'text/csv', buffer: Buffer.from(`title,slug,excerpt,body,author,category\nQA final extra import ${stamp},qa-final-extra-import-${stamp},e,b,nobody-by-this-slug,no-such-category`) });
      await p.waitForTimeout(600);
      const t = await dlg.innerText();
      note(`import preview with unknown author/category: ${JSON.stringify(t.replace(/\s+/g, ' ').slice(0, 400))}`);
      check(/nobody-by-this-slug|unknown|not found|no (author|record)/i.test(t) && /Row 2/.test(t), 'the import preview flags references that match no record');
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
    });

    // 4. Revert to live while an autosave is pending (category fixture, promoted).
    await step('revert-pending', async () => {
      const name = `QA final extra cat ${stamp}`;
      const fx = (await api('POST', col('article-categories'), { values: { name, slug: `qa-final-extra-cat-${stamp}`, description: 'Live.' } })).data;
      created.push(['article-categories', fx.id]);
      await api('POST', `${env.api}/api/cms/collections/article-categories/status`, { recordIds: [fx.id], publishStatus: 'queued_to_publish' });
      const q = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (q.length !== 1) { note('article-categories queue holds others; skipped'); return; }
      await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
      await p.reload();
      await openIn('Article categories', name);
      const desc = p.getByRole('textbox', { name: 'Description', exact: true });
      await desc.fill('Draft one.');
      await statusIs('Saved');
      await desc.fill('Draft two, pending');
      // Revert immediately, before the debounce.
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      await p.waitForTimeout(2500);
      const r = await rec('article-categories', fx.id);
      check(r.publishStatus === 'published' && r.values.description === 'Live.' && await desc.inputValue() === 'Live.', `Revert with a pending edit ends published with the live value (status ${r.publishStatus}, value ${JSON.stringify(r.values.description)})`);
      // 5. Preflight: make the queued record invalid behind the queue's back.
      await desc.fill('Queued, valid.');
      await statusIs('Saved');
      await p.locator('header').getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      const cur = await rec('article-categories', fx.id);
      const put = await api('PUT', `${col('article-categories')}/${fx.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, publishStatus: 'queued_to_publish', values: { ...cur.values, name: '' } } });
      note(`API PUT of a queued record with an empty required name: ok=${put.ok} status=${put.data?.publishStatus ?? put.error?.code} ${put.error?.message ?? ''}`);
      check(!put.ok || put.data?.publishStatus !== 'queued_to_publish', 'the API never keeps an invalid record in the queue');
      const q2 = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(x => x.publishStatus === 'queued_to_publish');
      if (q2.length === 1 && q2[0].id === fx.id && q2[0].values.name === '') {
        const pr = await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
        note(`publish with an invalid queued record: ${JSON.stringify(pr).slice(0, 300)}`);
        check(!pr.ok && (await pub('article-categories')).find(x => x.id === fx.id)?.values.name === name, 'publish preflight refuses the invalid queued record and the live version stays');
      }
    });
    return { log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
