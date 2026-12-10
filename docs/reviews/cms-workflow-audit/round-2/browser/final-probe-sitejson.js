// Final functional review probe (see functional-review-final.md). Run with page.cmsAuditEnv = { cms, api, out }.
async page => {
  const env = page.cmsAuditEnv;
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const puts = [];
  p.on('request', r => { if (r.method() === 'PUT') puts.push(r.url()); });
  let headers, site0;
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-final@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    site0 = (await (await p.request.get(`${col('site-settings')}?limit=5`, { headers })).json()).data.records[0];
    await p.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
    const region = p.getByRole('region', { name: 'Site settings' });
    const schema = p.getByRole('textbox', { name: 'Sitewide schema markup', exact: true }).or(p.getByRole('textbox', { name: 'Schema markup', exact: true })).first();
    await schema.waitFor();
    log.push('schema label count: ' + await p.getByRole('textbox', { name: 'Sitewide schema markup', exact: true }).count());
    const save = region.getByRole('button', { name: 'Save', exact: true });
    for (const v of ['{"@context": "https://schema.org", "name": "No type"}', '{"@context": ']) {
      await schema.fill(v);
      await p.waitForTimeout(300);
      log.push(`value ${JSON.stringify(v)}: aria-invalid=${await schema.getAttribute('aria-invalid')} saveDisabled=${await save.isDisabled()} msg=${JSON.stringify((await region.innerText()).match(/[^\n]*(@type|JSON|Expected|Unexpected)[^\n]*/g)?.slice(0, 3))}`);
      const n = puts.length;
      if (await save.isEnabled()) { await save.click(); await p.waitForTimeout(800); }
      await p.keyboard.press('ControlOrMeta+s'); await p.waitForTimeout(800);
      const stored = (await (await p.request.get(`${col('site-settings')}/${site0.id}`, { headers })).json()).data;
      log.push(`  after Save + ⌘S: PUTs ${puts.length - n}; stored schema changed=${stored.values.schemaMarkup !== site0.values.schemaMarkup}; toasts=${JSON.stringify(await p.locator('[data-sonner-toast], [role=alert]').allInnerTexts())}`);
    }
    await p.screenshot({ path: `${env.out}/final-settings-site-jsonld.png` });
    return { log };
  } finally {
    const cur = (await (await p.request.get(`${col('site-settings')}/${site0.id}`, { headers })).json()).data;
    if (JSON.stringify(cur.values) !== JSON.stringify(site0.values) || cur.publishStatus !== site0.publishStatus) {
      const r = await (await p.request.put(`${col('site-settings')}/${site0.id}`, { headers, data: { expectedModifiedAt: cur.modifiedAt, record: { ...cur, publishStatus: site0.publishStatus, values: site0.values } } })).json();
      log.push('restored ' + r.ok);
    }
    await ctx.close();
  }
}
