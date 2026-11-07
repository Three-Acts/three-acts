// A blank persisted slug must not be described as generated from the title.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5206', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = `${env.api}/api/cms/collections/articles/records`;
  let headers, record;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const title = `QA r3 empty slug ${Date.now()}`;
    record = (await api('POST', col, { values: { title, slug: '' } })).data;
    await p.reload(); await p.getByRole('grid').first().waitFor();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(title);
    await p.waitForTimeout(300);
    await p.getByRole('gridcell', { name: title, exact: true }).click();
    const slug = p.getByRole('textbox', { name: 'Slug', exact: true });
    await slug.waitFor(); await p.waitForTimeout(700);
    const value = await slug.inputValue();
    const hint = p.getByText('Generated from the title — edit to override.', { exact: true });
    note(`slug=${JSON.stringify(value)}; generated hint count=${await hint.count()}`);
    check(value === '' && await hint.count() === 0, 'empty persisted slug has no generated-slug hint');
    await p.screenshot({ path: `${env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional'}/${env.tag}-n13-empty-slug.png` });
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    return { results: log };
  } finally {
    if (headers && record?.id) await p.request.delete(`${col}/${record.id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
