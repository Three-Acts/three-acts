// Independent N7 validation: an untouched New item in one same-origin tab
// must remain owned by that tab when another tab starts, reloads, or closes.
// Uses one uniquely named fixture and removes it in finally.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5204', api: 'http://localhost:5205', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const a = await ctx.newPage();
  const b = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const collection = `${env.api}/api/cms/collections/articles/records`;
  let headers, id;
  const login = async p => {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
  };
  try {
    await login(a);
    headers = { Authorization: `Bearer ${await a.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const [created] = await Promise.all([
      a.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
      a.getByRole('button', { name: 'New Article', exact: true }).click()
    ]);
    id = (await created.json()).data.id;
    await a.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    const live = await a.request.get(`${collection}/${id}`, { headers });
    check(live.status() === 200, 'New record is available while its first tab is open');

    await login(b);
    const afterOpen = await a.request.get(`${collection}/${id}`, { headers });
    note(`after second tab startup: record GET ${afterOpen.status()}`);
    check(afterOpen.status() === 200, 'second tab startup leaves the first tab New record available');

    // Reload is the cleanup event implicated by the finding. Test it in B while
    // A remains open, then make a real edit in A and verify persisted content.
    await b.reload();
    await b.getByRole('grid').first().waitFor();
    const afterReload = await a.request.get(`${collection}/${id}`, { headers });
    note(`after second tab reload: record GET ${afterReload.status()}`);
    check(afterReload.status() === 200, 'second tab reload leaves the first tab New record available');

    const title = a.getByRole('textbox', { name: 'Title', exact: true });
    await title.waitFor({ state: 'visible', timeout: 5000 });
    await title.fill(`QA r3 independent n7 ${Date.now()}`);
    await a.waitForTimeout(1800);
    const saved = await a.request.get(`${collection}/${id}`, { headers });
    const data = saved.ok() ? (await saved.json()).data : null;
    note(`after edit: GET ${saved.status()}, title ${JSON.stringify(data?.values?.title)}, UI ${JSON.stringify(await a.locator('[role="status"], [role="alert"]').allInnerTexts())}`);
    check(saved.status() === 200 && data?.values?.title?.startsWith('QA r3 independent n7 '), 'first tab edits persist after the second tab starts and reloads');
    await a.screenshot({ path: `${out}/${env.tag}-n7-two-tab.png` });
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    await a.screenshot({ path: `${out}/${env.tag}-n7-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    if (id && headers) await a.request.delete(`${collection}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
