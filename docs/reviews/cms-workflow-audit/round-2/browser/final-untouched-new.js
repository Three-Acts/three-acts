// Final functional review F11 follow-up: an untouched New record is removed when the editor
// is left in-app (Back, sidebar). What happens when the tab is reloaded or closed instead?
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'final' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  let p = await ctx.newPage();
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const base = `${env.api}/api/cms/collections/articles/records`;
  const made = [];
  let headers;
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.accept(); });
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-final@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const create = async () => {
      const [resp] = await Promise.all([p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'), p.getByRole('button', { name: 'New Article', exact: true }).click()]);
      const id = (await resp.json()).data.id; made.push(id);
      await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
      return id;
    };
    // Sidebar switch.
    let id = await create();
    await p.getByRole('button', { name: /^FAQs\s+\d+$/ }).click();
    await p.getByRole('grid').first().waitFor(); await p.waitForTimeout(1000);
    check((await p.request.get(`${base}/${id}`, { headers })).status() === 404, 'New → switch collection removes the untouched record');
    await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
    await p.getByRole('grid').first().waitFor();
    // Reload.
    id = await create();
    await p.reload();
    await p.getByRole('grid').first().waitFor(); await p.waitForTimeout(1000);
    const afterReload = (await p.request.get(`${base}/${id}`, { headers })).status();
    note(`New → browser reload: record GET ${afterReload}; beforeunload prompts ${dialogs.length}`);
    check(afterReload === 404, 'New → reload leaves no Untitled record');
    // Close tab.
    id = await create();
    await p.close({ runBeforeUnload: true });
    await new Promise(r => setTimeout(r, 1500));
    p = await ctx.newPage();
    const afterClose = (await p.request.get(`${base}/${id}`, { headers })).status();
    note(`New → close tab: record GET ${afterClose}`);
    check(afterClose === 404, 'New → close tab leaves no Untitled record');
    return { log };
  } finally {
    for (const id of made) await (p.isClosed() ? null : p.request.delete(`${base}/${id}`, { headers }).catch(() => {}));
    await ctx.close();
  }
}
