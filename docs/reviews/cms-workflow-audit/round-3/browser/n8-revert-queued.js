// Round-3 probe: Revert to live from "queued with a live version", with and without a
// preceding 503 on the status change. Fixture category promoted collection-scoped (queue checked).
async page => {
  const env = Object.assign({ cms: 'http://localhost:5204', api: 'http://localhost:5205', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const reqs = [];
  p.on('response', async r => { if (r.url().includes('/api/cms/') && r.request().method() !== 'GET') reqs.push(`${r.request().method()} ${r.url().split('/api/cms/')[1]} ${r.status()} ${(r.request().postData() || '').slice(0, 160)}`); });
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const header = () => p.locator('header').filter({ has: p.getByRole('button', { name: 'Back to table', exact: true }) });
  const ui = async () => [...await p.getByRole('alert').allInnerTexts(), ...await p.getByRole('status').allInnerTexts(), ...await p.getByText(/Live site is up to date|Draft changes — live site unchanged|Queued — |Not on the live site/).allInnerTexts()].map(t => t.replace(/\s+/g, ' ')).filter(Boolean);
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    for (const with503 of [false]) {
      const name = `QA r3 revertq ${with503 ? '503' : 'plain'} ${stamp}`;
      const fx = (await api('POST', col('article-categories'), { values: { name, slug: `qa-r3-revertq-${with503 ? '503' : 'plain'}-${stamp}`, description: 'Live words.' } })).data;
      created.push(fx.id);
      await api('POST', `${env.api}/api/cms/collections/article-categories/status`, { recordIds: [fx.id], publishStatus: 'queued_to_publish' });
      const q = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (q.length !== 1 || q[0].id !== fx.id) { fail(`scoped article-categories queue is not fixture-only (${q.map(x => x.id).join(',')}); stopped before publish`); break; }
      await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'article-categories' });
      await p.reload();
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await p.getByRole('gridcell', { name, exact: true }).click();
      const desc = p.getByRole('textbox', { name: 'Description', exact: true });
      await desc.waitFor();
      await desc.fill('Private draft words.');
      await statusIs('Saved');
      reqs.length = 0;
      if (with503) {
        let fail503 = true;
        await p.route('**/api/cms/collections/article-categories/status', r => (fail503 ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'unavailable', message: 'stubbed' } }) }) : r.continue()));
        await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
        await p.waitForTimeout(1200);
        note(`[503] after failed queue: ${JSON.stringify(await ui())}`);
        fail503 = false;
        await p.unroute('**/api/cms/collections/article-categories/status');
      }
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      note(`[${with503 ? '503' : 'plain'}] queued: ${JSON.stringify(await ui())}; revert buttons ${await p.getByRole('button', { name: 'Revert to live version', exact: true }).count()}`);
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      note(`revert dialog: ${JSON.stringify(await dlg.innerText())}`);
      await dlg.getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.waitForTimeout(3000);
      const r = await rec('article-categories', fx.id);
      note(`[${with503 ? '503' : 'plain'}] after revert: server ${r.publishStatus} desc=${JSON.stringify(r.values.description)} liveValues=${JSON.stringify(r.liveValues ?? r.publishedValues)}; UI ${JSON.stringify(await ui())}; editor desc ${JSON.stringify(await desc.inputValue())}; requests ${JSON.stringify(reqs)}`);
      const cleanUi = JSON.stringify(await ui());
      check(r.publishStatus === 'published' && r.values.description === 'Live words.' && !/Queued|Unsaved/.test(cleanUi), `[${with503 ? '503' : 'plain'}] Revert from Queued ends published, clean, with the live value`);
      await p.screenshot({ path: `${out}/${env.tag}-probe-revert-queued-${with503 ? '503' : 'plain'}.png` });
      // Then an ordinary edit after the revert: what status does it get?
      await desc.fill('Edit after revert.');
      await statusIs('Saved'); await p.waitForTimeout(800);
      const e = await rec('article-categories', fx.id);
      const remainingQueue = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(x => x.publishStatus === 'queued_to_publish');
      note(`[${with503 ? '503' : 'plain'}] edit after revert: server ${e.publishStatus}; liveValues=${JSON.stringify(e.liveValues ?? e.publishedValues)}; queue=${remainingQueue.map(x => x.id).join(',')}; UI ${JSON.stringify(await ui())}`);
      check(e.publishStatus === 'draft' && e.values.description === 'Edit after revert.' && e.liveValues?.description === 'Live words.' && remainingQueue.every(x => x.id !== fx.id), `[${with503 ? '503' : 'plain'}] a later edit stays Draft, keeps live data unchanged, and does not requeue`);
      // Control: an edit on a record queued on purpose.

      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      const g = p.getByRole('alertdialog');
      if (await g.waitFor({ timeout: 1500 }).then(() => true).catch(() => false)) { note(`leave guard: ${JSON.stringify(await g.innerText())}`); await g.getByRole('button', { name: /Discard/ }).click(); }
    }
    return { results: log };
  } finally {
    for (const id of created) await p.request.delete(`${col('article-categories')}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
