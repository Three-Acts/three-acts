// Functional review F5: a refused bulk queue names its records and can go ahead with the rest.
// Three fixture Article categories (two with no slug, one complete) → Select all three →
// Update items → Queue to publish. Expected: nothing changes; the banner lists both invalid
// titles with their reasons; "Queue the 1 other" queues only the valid one.
// Fixtures are created through the API and deleted afterwards; nothing is published.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'bulk-refusal@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const base = `${env.api}/api/cms/collections/article-categories/records`;
  let headers;
  const ids = [];
  try {
    await page.goto(`${env.cms}/`);
    await Promise.race([
      page.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
      page.getByRole('button', { name: /^Publish site/ }).waitFor().catch(() => {})
    ]);
    if (await page.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await page.getByRole('textbox', { name: 'Email', exact: true }).fill(env.email);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(env.password);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    headers = { Authorization: `Bearer ${token}` };
    const stamp = Date.now();
    const make = async (name, slug) => {
      const body = await (await page.request.post(base, { headers, data: { values: { name, slug } } })).json();
      if (!body.ok) throw new Error(JSON.stringify(body));
      ids.push(body.data.id);
      return body.data;
    };
    const badA = await make(`Bulk refusal A ${stamp}`, '');
    const badB = await make(`Bulk refusal B ${stamp}`, '');
    const good = await make(`Bulk refusal OK ${stamp}`, `bulk-refusal-ok-${stamp}`);

    await page.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
    await page.getByRole('grid', { name: 'Article categories table', exact: true }).waitFor();
    await page.getByRole('searchbox').or(page.getByPlaceholder('Search article categories…')).first().fill(`Bulk refusal`);
    await page.getByRole('button', { name: 'Select', exact: true }).click();
    for (const record of [badA, badB, good]) {
      // Selection mode: a row toggles itself (aria-selected).
      await page.locator(`[role="row"][data-record-id="${record.id}"]`).click();
    }
    await page.getByRole('status').filter({ hasText: '3 selected' }).waitFor();
    await page.getByRole('button', { name: 'Update items', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
    const banner = page.getByRole('alert').filter({ hasText: "Can't queue" });
    await banner.waitFor();
    const text = await banner.innerText();
    check(/Can't queue 2 of 3/.test(text), `the banner counts the refused items (${text.split('\n')[0]})`);
    check(text.includes(badA.values.name) && text.includes(badB.values.name) && !text.includes(good.values.name), 'it names both invalid records, not the valid one');
    check(/slug/i.test(text), 'each refused record says why');
    const statuses = async () => Object.fromEntries((await Promise.all(ids.map(async id => (await (await page.request.get(`${base}/${id}`, { headers })).json()).data))).map(record => [record.id, record.publishStatus]));
    check(Object.values(await statuses()).every(status => status !== 'queued_to_publish'), 'nothing was queued by the refused batch');
    await page.screenshot({ path: `${env.out}/${env.tag}-bulk-refusal.png` });
    await banner.getByRole('button', { name: 'Queue the 1 other', exact: true }).click();
    await banner.waitFor({ state: 'detached' });
    const after = await statuses();
    check(after[good.id] === 'queued_to_publish' && after[badA.id] !== 'queued_to_publish' && after[badB.id] !== 'queued_to_publish', '"Queue the 1 other" queued only the valid record');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    for (const id of ids) if (headers) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
