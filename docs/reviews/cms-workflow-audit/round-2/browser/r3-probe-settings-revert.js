// Round-3 probe: site settings Revert to live from Queued — does the header follow the server?
// Site settings are edited and restored to their original values and status in `finally`.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const reqs = [];
  p.on('response', r => { if (r.url().includes('/api/cms/') && r.request().method() !== 'GET') reqs.push(`${r.request().method()} ${r.status()} ${JSON.parse(r.request().postData() || '{}')?.record?.publishStatus ?? ''}`); });
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  let headers; let site0;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const liveState = async () => (await p.getByText(/Live site is up to date|Draft changes — live site unchanged|Queued — |Not on the live site/).allInnerTexts()).join(' | ');
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    site0 = (await api('GET', `${col('site-settings')}?limit=5`)).data.records[0];
    await p.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
    const region = p.getByRole('region', { name: 'Site settings' });
    const handle = p.getByRole('textbox', { name: 'Twitter handle', exact: true });
    await handle.waitFor();
    note(`at open: server ${site0.publishStatus}; header ${JSON.stringify(await liveState())}`);
    await handle.fill('@qa_r3_probe');
    await region.getByRole('button', { name: 'Save', exact: true }).click();
    await p.waitForTimeout(800);
    await region.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await p.getByText(/^Queued — /).waitFor();
    reqs.length = 0;
    await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    for (const t of [500, 1500, 3000, 6000]) {
      await p.waitForTimeout(t === 500 ? 500 : t - [500, 1500, 3000, 6000][[500, 1500, 3000, 6000].indexOf(t) - 1]);
      const r = await rec('site-settings', site0.id);
      note(`+${t}ms: server ${r.publishStatus}; header ${JSON.stringify(await liveState())}; revert btn ${await p.getByRole('button', { name: 'Revert to live version', exact: true }).count()}; queue btn ${await region.getByRole('button', { name: 'Queue to publish', exact: true }).count()}`);
    }
    note(`requests during revert: ${JSON.stringify(reqs)}`);
    await p.screenshot({ path: `${out}/${env.tag}-probe-settings-revert-queued.png` });
    const finalServer = (await rec('site-settings', site0.id)).publishStatus;
    const finalHeader = await liveState();
    check(!(finalServer === 'published' && /Queued/.test(finalHeader)), `the settings header matches the server after Revert from Queued (server ${finalServer}; header ${finalHeader})`);
    // Reload: what does the header say now?
    await p.reload(); await p.getByRole('grid').first().waitFor().catch(() => {});
    await p.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
    await handle.waitFor();
    note(`after reload: header ${JSON.stringify(await liveState())}`);
    return { log };
  } finally {
    if (site0) {
      const cur = (await api('GET', `${col('site-settings')}/${site0.id}`)).data;
      if (JSON.stringify(cur.values) !== JSON.stringify(site0.values) || cur.publishStatus !== site0.publishStatus) {
        const r = await api('PUT', `${col('site-settings')}/${site0.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, publishStatus: site0.publishStatus === 'published' ? 'draft' : site0.publishStatus, values: { ...site0.values } } });
        log.push(`RESTORE site-settings: ok=${r.ok} status=${r.data?.publishStatus} (was ${site0.publishStatus}); values equal=${JSON.stringify(r.data?.values) === JSON.stringify(site0.values)}`);
      } else log.push('RESTORE site-settings: already original');
    }
    await ctx.close();
  }
}
