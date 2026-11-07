// Final functional review probe (see functional-review-final.md). Run with page.cmsAuditEnv = { cms, api, out }.
async page => {
  const env = page.cmsAuditEnv;
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const writes = [];
  p.on('request', r => { if (r.url().includes('/api/cms/') && !['GET','OPTIONS'].includes(r.method())) writes.push(`${new Date().toISOString()} ${r.method()} ${r.url()} ${(r.postData()||'').slice(0,300)}`); });
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-final@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    const headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const recs = (await (await p.request.get(`${env.api}/api/cms/collections/articles/records?limit=500`, { headers })).json()).data.records;
    const target = recs.find(r => r.id === 'article-design-field');
    log.push(`target: ${target.values.title} status=${target.publishStatus} mod=${target.modifiedAt}`);
    for (let i = 0; i < 3; i++) {
      await p.getByRole('gridcell', { name: target.values.title, exact: true }).click();
      await p.getByRole('button', { name: /Back to/ }).first().waitFor();
      await p.waitForTimeout(i === 0 ? 3000 : 250);
      await p.getByRole('button', { name: /Back to/ }).first().click();
      await p.getByRole('grid').first().waitFor();
      await p.waitForTimeout(2000);
      const after = (await (await p.request.get(`${env.api}/api/cms/collections/articles/records/${target.id}`, { headers })).json()).data;
      log.push(`open #${i + 1}: status=${after.publishStatus} mod=${after.modifiedAt}`);
    }
    log.push(`writes: ${writes.length}`); writes.forEach(w => log.push(w));
    return { log };
  } finally { await ctx.close(); }
}
