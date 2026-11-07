// Final functional review: does editing a referenced record's title/name (slug linked to it)
// or a LIVE category's slug silently break the references that point at it?
// Fixtures "QA final rename" are created via the API and deleted. Category promotion is
// collection-scoped and only when the article-categories queue holds just the fixture.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'final' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-final';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const openIn = async (sidebar, name) => {
    await p.getByRole('button', { name: new RegExp(`^${sidebar}\\s+\\d+$`) }).click();
    await p.getByRole('grid').first().waitFor();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(name);
    await p.waitForTimeout(300);
    await p.getByRole('gridcell', { name, exact: true }).click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(400);
  };
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-final@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    // A. Never-live author whose slug follows its name: fix a typo in the name.
    const name = `QA final rename authr ${stamp}`;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const au = (await api('POST', col('authors'), { values: { name, slug, bio: 'Bio.' } })).data; created.push(['authors', au.id]);
    const art = (await api('POST', col('articles'), { values: { title: `QA final rename article ${stamp}`, slug: `qa-final-rename-article-${stamp}`, author: slug } })).data; created.push(['articles', art.id]);
    await p.reload();
    await openIn('Authors', name);
    const nameBox = p.getByRole('textbox', { name: 'Name', exact: true });
    await nameBox.fill(name.replace('authr', 'author'));
    await statusIs('Saved'); await p.waitForTimeout(800);
    const auAfter = await rec('authors', au.id);
    note(`author slug after fixing a typo in the name: ${slug} → ${auAfter.values.slug}`);
    const artAfter = await rec('articles', art.id);
    check(artAfter.values.author === auAfter.values.slug, `the article still points at the author after a name typo fix (article author ${artAfter.values.author})`);
    await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(`QA final rename article ${stamp}`);
    await p.waitForTimeout(300);
    const row = await p.getByRole('grid', { name: 'Articles table' }).getByRole('row').nth(1).innerText();
    note(`articles table row after the rename: ${JSON.stringify(row.replace(/\s+/g, ' '))}`);
    await p.screenshot({ path: `${out}/${env.tag}-extra-rename-broken-reference.png` });
    // B. Live category: change the slug (live-slug warning) — does it mention references?
    const cname = `QA final rename cat ${stamp}`;
    const cat = (await api('POST', col('article-categories'), { values: { name: cname, slug: `qa-final-rename-cat-${stamp}`, description: 'x' } })).data; created.push(['article-categories', cat.id]);
    const art2 = (await api('POST', col('articles'), { values: { title: `QA final rename article2 ${stamp}`, slug: `qa-final-rename-article2-${stamp}`, category: cat.values.slug } })).data; created.push(['articles', art2.id]);
    await api('POST', `${env.api}/api/cms/collections/article-categories/status`, { recordIds: [cat.id], publishStatus: 'queued_to_publish' });
    const q = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
    if (q.length === 1 && q[0].id === cat.id) {
      await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
      await p.reload();
      await openIn('Article categories', cname);
      await p.getByRole('textbox', { name: 'Slug', exact: true }).fill(`qa-final-rename-cat-${stamp}-new`);
      await p.waitForTimeout(400);
      const warn = await p.getByText(/This is live at/).innerText().catch(() => '');
      note(`live slug warning: ${JSON.stringify(warn)}`);
      check(/referenc|article|item/i.test(warn), 'the live-slug warning mentions the records that reference this slug');
      await statusIs('Saved'); await p.waitForTimeout(600);
      note(`article2 category after the live category slug change: ${(await rec('articles', art2.id)).values.category}`);
    } else note('article-categories queue holds others; live case skipped');
    return { log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
