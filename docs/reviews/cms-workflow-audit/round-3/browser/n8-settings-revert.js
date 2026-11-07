// Direct N8 regression on site and page settings. The API store is the isolated
// final review store; both seeded settings records are reverted before exit.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5206', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  let headers, site0, page0;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const stateText = async () => (await p.locator('[role="status"], [role="alert"]').allInnerTexts()).join(' | ');
  const restore = async (collection, original) => {
    if (!original || !headers) return;
    const now = await rec(collection, original.id);
    if (JSON.stringify(now.values) !== JSON.stringify(original.values) || now.publishStatus !== original.publishStatus) {
      const result = await api('PUT', `${col(collection)}/${original.id}`, { expectedModifiedAt: now.modifiedAt, record: { ...now, publishStatus: original.publishStatus, values: original.values } });
      log.push(`RESTORE ${collection}: ok=${result.ok} values=${JSON.stringify(result.data?.values) === JSON.stringify(original.values)} status=${result.data?.publishStatus}`);
    }
  };
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    site0 = structuredClone((await api('GET', `${col('site-settings')}?limit=5`)).data.records[0]);
    page0 = structuredClone((await api('GET', `${col('page-settings')}?limit=100`)).data.records.find(r => r.values.pageName === 'Terms'));

    // Site settings: explicit Save -> Queue -> Revert, then edit again.
    await p.getByRole('button', { name: 'Site', exact: true }).click();
    const siteRegion = p.getByRole('region', { name: 'Site settings' });
    const handle = siteRegion.getByRole('textbox', { name: 'Twitter handle', exact: true });
    await handle.waitFor();
    await handle.fill('@qa_n8_site');
    await siteRegion.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
    await siteRegion.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await p.getByText(/^Queued — /).waitFor();
    await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    await p.getByText('Live site is up to date', { exact: true }).waitFor();
    let current = await rec('site-settings', site0.id);
    check(current.publishStatus === 'published' && JSON.stringify(current.values) === JSON.stringify(current.liveValues), `site settings Revert from Queued ends published with live values (${current.publishStatus})`);
    check(!(await stateText()).includes('Queued') && !(await stateText()).includes('Unsaved'), `site settings shows clean published status after Revert (${await stateText()})`);
    await handle.fill('@qa_n8_site_after_revert');
    await siteRegion.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
    current = await rec('site-settings', site0.id);
    check(current.publishStatus === 'draft' && current.values.twitterHandle === '@qa_n8_site_after_revert' && current.liveValues?.twitterHandle === site0.liveValues?.twitterHandle, `site settings edit after Revert remains Draft and preserves live snapshot (${current.publishStatus})`);
    const siteQueue = (await api('GET', `${col('site-settings')}?limit=20`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
    check(siteQueue.every(r => r.id !== site0.id), 'site settings edit after Revert does not requeue the record');
    await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    await p.getByText('Live site is up to date', { exact: true }).waitFor();

    // Page settings: same transition, with the Terms SEO title.
    await p.getByRole('button', { name: 'Page', exact: true }).click();
    await p.getByRole('button', { name: /^Terms\b/ }).first().click();
    const pageRegion = p.getByRole('region', { name: 'Terms settings' });
    const meta = pageRegion.getByRole('textbox', { name: 'Meta title', exact: true });
    await meta.waitFor();
    await meta.fill('QA N8 page queued title');
    await pageRegion.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
    await pageRegion.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await p.getByText(/^Queued — /).waitFor();
    await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    await p.getByText('Live site is up to date', { exact: true }).waitFor();
    current = await rec('page-settings', page0.id);
    check(current.publishStatus === 'published' && JSON.stringify(current.values) === JSON.stringify(current.liveValues) && meta.inputValue && (await meta.inputValue()) === page0.liveValues.metaTitle, `page settings Revert from Queued ends clean, published, with live SEO (${current.publishStatus})`);
    await meta.fill('QA N8 page title after Revert');
    await pageRegion.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
    current = await rec('page-settings', page0.id);
    check(current.publishStatus === 'draft' && current.values.metaTitle === 'QA N8 page title after Revert' && current.liveValues?.metaTitle === page0.liveValues?.metaTitle, `page settings edit after Revert remains Draft and preserves live snapshot (${current.publishStatus})`);
    const pageQueue = (await api('GET', `${col('page-settings')}?limit=100`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
    check(pageQueue.every(r => r.id !== page0.id), 'page settings edit after Revert does not requeue the record');
    await p.screenshot({ path: `${out}/${env.tag}-n8-settings-revert.png` });
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    await p.screenshot({ path: `${out}/${env.tag}-n8-settings-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    await restore('site-settings', site0).catch(e => log.push(`RESTORE site-settings failed: ${e.message}`));
    await restore('page-settings', page0).catch(e => log.push(`RESTORE page-settings failed: ${e.message}`));
    await ctx.close();
  }
}
