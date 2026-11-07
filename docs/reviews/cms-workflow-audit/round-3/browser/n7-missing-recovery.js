// Delete the active New record elsewhere, then verify truthful recovery and Save as new.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5206', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage(); const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = `${env.api}/api/cms/collections/articles/records`;
  let headers, deletedId, recoveryTitle;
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
    const [response] = await Promise.all([
      p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
      p.getByRole('button', { name: 'New Article', exact: true }).click()
    ]);
    deletedId = (await response.json()).data.id;
    await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    await p.request.delete(`${col}/${deletedId}`, { headers });
    recoveryTitle = `QA r3 missing recovery ${Date.now()}`;
    await p.getByRole('textbox', { name: 'Title', exact: true }).fill(recoveryTitle);
    await p.getByRole('textbox', { name: 'Excerpt', exact: true }).fill('The author’s typed work survives the missing record.');
    const state = p.getByText('Deleted elsewhere', { exact: true });
    await state.waitFor({ timeout: 10000 });
    const recovery = p.getByText(/This item was deleted elsewhere/);
    const saveAsNew = p.getByRole('button', { name: 'Save as new item', exact: true });
    const retry = p.getByRole('button', { name: 'Retry', exact: true });
    note(`missing state=${await state.innerText()}; recovery copy=${await recovery.innerText().catch(() => '')}; Save as new=${await saveAsNew.count()}; Retry=${await retry.count()}; current title=${await p.getByRole('textbox', { name: 'Title', exact: true }).inputValue()}`);
    check(await recovery.count() > 0 && await saveAsNew.isVisible() && await retry.count() === 0, 'missing record explains edits are retained and offers Save as new without a futile Retry');
    await saveAsNew.click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor({ timeout: 10000 });
    const records = (await api('GET', `${col}?limit=1000`)).data.records;
    const saved = records.find(record => record.values.title === recoveryTitle);
    note(`recovery item=${JSON.stringify(saved && { id: saved.id, status: saved.publishStatus, title: saved.values.title, excerpt: saved.values.excerpt })}`);
    check(Boolean(saved) && saved.id !== deletedId && saved.values.excerpt === 'The author’s typed work survives the missing record.', 'Save as new persists the retained title and excerpt as a distinct item');
    deletedId = null; // the original is already missing; remove the recovery record below.
    await p.screenshot({ path: `${out}/${env.tag}-n7-missing-recovery.png` });
    if (saved) await p.request.delete(`${col}/${saved.id}`, { headers }).catch(() => {});
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    await p.screenshot({ path: `${out}/${env.tag}-n7-recovery-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    if (headers && recoveryTitle) {
      const items = await api('GET', `${col}?limit=1000`).catch(() => null);
      for (const item of items?.data?.records?.filter(record => record.values.title === recoveryTitle) ?? []) await p.request.delete(`${col}/${item.id}`, { headers }).catch(() => {});
    }
    await ctx.close();
  }
}
