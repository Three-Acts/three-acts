// Round-3 functional review helper: logs in, prints every collection's queue and
// any QA/Untitled leftovers. Read-only.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    const headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const cols = (await (await p.request.get(`${env.api}/api/cms/collections`, { headers })).json()).data;
    for (const c of cols) {
      const recs = (await (await p.request.get(`${env.api}/api/cms/collections/${c.id}/records?limit=1000`, { headers })).json()).data.records;
      const queued = recs.filter(r => r.publishStatus === 'queued_to_publish').map(r => r.values[c.titleField] || r.id);
      const qa = recs.filter(r => /QA|^untitled$|Untitled/i.test(String(r.values[c.titleField] ?? '')) || !String(r.values[c.titleField] ?? '').trim()).map(r => `${r.id}:${r.values[c.titleField] || '(empty)'}`);
      log.push(`${c.id} total=${recs.length} queued=${JSON.stringify(queued)}${qa.length ? ` qa/empty=${JSON.stringify(qa)}` : ''}`);
    }
    return { log };
  } finally { await ctx.close(); }
}
