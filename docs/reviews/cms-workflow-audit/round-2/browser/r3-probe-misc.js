// Round-3 probes (no publishing): N1 on an explicit-save reference (product review without a
// product); the two-tab untouched-New deletion — what Retry and Back do afterwards; an
// imported/API record with an empty slug. Fixtures "QA r3 misc" are deleted in `finally`.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-misc-error-${name}.png` }).catch(() => {}); } };
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const ui = async pg => (await pg.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"]')].map(el => el.textContent.trim()).filter(Boolean)));
  const login = async pg => {
    await pg.goto(env.cms);
    const email = pg.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), pg.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await pg.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await pg.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await pg.getByRole('grid').first().waitFor();
  };
  try {
    await login(p);
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    await step('n1-review', async () => {
      const r = await api('POST', col('product-reviews'), { values: { title: `QA r3 misc review ${stamp}`, customerName: 'QA', rating: '5' } });
      note(`create review without product: ok=${r.ok} ${r.error?.message ?? ''}`);
      if (!r.ok) return;
      created.push(['product-reviews', r.data.id]);
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await p.getByRole('button', { name: /^Product reviews\s+\d+$/ }).click();
      await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(`QA r3 misc review ${stamp}`);
      await p.waitForTimeout(400);
      await p.getByRole('gridcell', { name: `QA r3 misc review ${stamp}`, exact: true }).click();
      await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
      await p.getByRole('textbox', { name: 'Customer name', exact: true }).fill('QA edited');
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForTimeout(1500);
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      const inv = await p.getByRole('combobox', { name: 'Product', exact: true }).getAttribute('aria-invalid');
      note(`save without a product: inline ${JSON.stringify(inline)}; Product aria-invalid ${inv}; UI ${JSON.stringify(await ui(p))}; stored ${JSON.stringify((await rec('product-reviews', r.data.id)).values.customerName)}`);
      check(inline.some(t => /Product/.test(t)) && inv === 'true' || (await rec('product-reviews', r.data.id)).values.customerName === 'QA edited', 'a required Product is reported on the picker (or the draft save is allowed)');
      await p.screenshot({ path: `${out}/${env.tag}-misc-review-no-product.png` });
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      const g = p.getByRole('alertdialog');
      if (await g.waitFor({ timeout: 1500 }).then(() => true).catch(() => false)) await g.getByRole('button', { name: /Discard/ }).click();
      await p.getByRole('grid').first().waitFor();
    });

    await step('two-tab-new', async () => {
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const [resp] = await Promise.all([p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'), p.getByRole('button', { name: 'New Article', exact: true }).click()]);
      const id = (await resp.json()).data.id; created.push(['articles', id]);
      await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
      // A second tab opens the CMS (e.g. to look something up).
      const p2 = await ctx.newPage();
      await login(p2);
      await p2.waitForTimeout(1500);
      const gone = (await p.request.get(`${col('articles')}/${id}`, { headers })).status();
      note(`after a second tab starts: the first tab's New record GET ${gone}`);
      await p2.close();
      await p.bringToFront();
      await p.getByRole('textbox', { name: 'Title', exact: true }).fill(`QA r3 misc two-tab ${stamp}`);
      const body = p.getByRole('textbox', { name: 'Body', exact: true });
      await body.click();
      await p.keyboard.type('A paragraph the author believes is being autosaved.');
      await p.waitForTimeout(3000);
      note(`tab A after typing: ${JSON.stringify(await ui(p))}`);
      const retry = p.getByRole('button', { name: 'Retry', exact: true }).first();
      if (await retry.isVisible().catch(() => false)) { await retry.click(); await p.waitForTimeout(2000); note(`after Retry: ${JSON.stringify(await ui(p))}`); }
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      const g = p.getByRole('alertdialog');
      const guarded = await g.waitFor({ timeout: 2000 }).then(() => true).catch(() => false);
      note(`Back after the record vanished: ${guarded ? JSON.stringify(await g.innerText()) : 'no dialog'}`);
      check(guarded, 'leaving asks before discarding the unsaveable text');
      if (guarded) await g.getByRole('button', { name: /Discard/ }).click();
      const leftovers = (await api('GET', `${col('articles')}?limit=500`)).data.records.filter(r => String(r.values.title).includes(`QA r3 misc two-tab ${stamp}`));
      note(`records holding the typed text: ${leftovers.length}`);
      check(gone === 200, 'a second tab starting never deletes the New record open in the first');
    });

    await step('empty-slug', async () => {
      const r = (await api('POST', col('articles'), { values: { title: `QA r3 misc noslug ${stamp}`, slug: '' } })).data; created.push(['articles', r.id]);
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(`QA r3 misc noslug ${stamp}`);
      await p.waitForTimeout(400);
      await p.getByRole('gridcell', { name: `QA r3 misc noslug ${stamp}`, exact: true }).click();
      const slug = p.getByRole('textbox', { name: 'Slug', exact: true });
      await slug.waitFor(); await p.waitForTimeout(800);
      const hint = await p.getByText('Generated from the title — edit to override.', { exact: true }).count();
      note(`record with a title and an empty slug: slug ${JSON.stringify(await slug.inputValue())}; "Generated from the title" shown ${hint}; stored ${JSON.stringify((await rec('articles', r.id)).values.slug)}`);
      check(!(hint && (await slug.inputValue()) === ''), 'the slug hint never claims a generated slug while the slug is empty');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });
    return { log };
  } finally {
    for (const [c, id] of [...created].reverse()) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
