// Independent functional review (round 2), area 4: publishing safety & clarity.
// Complements the re-runs of publish-actions.js / status-validation.js /
// unpublish.js / publication.js with the states those scripts skip:
// queued WITH a live version, unpublish from a draft, delete of a live record,
// the publish review content (Cancel only), and a rich-text FAQ draft vs the
// public route. Promotion is collection-scoped to article-categories and only
// after checking its queue holds nothing but the fixture. No deploy request
// (all /api/deploy requests are aborted by a route guard).
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195' }, page.cmsAuditEnv || {}, { tag: 'review' });
  const out = '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const forbidden = [];
  p.on('request', r => { if (/\/api\/cms\/publish$/.test(r.url())) forbidden.push(r.url()); });
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-pub-error-${name}.png` }).catch(() => {}); } };
  const statusIs = (label, timeout = 15000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const pub = async id => (await (await p.request.get(`${env.api}/api/content/collections/${id}/records?limit=500`)).json()).data.records;
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const header = () => p.locator('header').filter({ has: p.getByRole('button', { name: 'Back to table', exact: true }) });
  const menuItems = async () => {
    const trigger = p.getByRole('button', { name: 'More publish options', exact: true });
    if (!(await trigger.count())) return [];
    await trigger.click();
    await p.getByRole('menuitem').first().waitFor();
    const items = await p.getByRole('menuitem').allInnerTexts();
    await p.keyboard.press('Escape');
    return items;
  };
  const editorState = async () => ({
    primary: await header().getByRole('button', { name: 'Queue to publish', exact: true }).count(),
    live: (await p.getByText(/Live site is up to date|Draft changes — live site unchanged|Queued — goes live at the next publish|Not on the live site|Queued — /).allInnerTexts()).join(' | '),
    revert: await p.getByRole('button', { name: 'Revert to live version', exact: true }).count(),
    menu: await menuItems()
  });
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('button', { name: 'Publish site', exact: true }).waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-review@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    // 1. Publish review dialog content, Cancel only.
    await step('review-dialog', async () => {
      const btn = p.getByRole('button', { name: 'Publish site', exact: true });
      note(`Publish site aria-description: ${await btn.getAttribute('aria-description')}`);
      await btn.click();
      const dlg = p.getByRole('dialog');
      await dlg.waitFor();
      await dlg.getByRole('region').first().waitFor({ timeout: 10000 }).catch(() => {});
      const text = await dlg.innerText();
      const regions = await dlg.getByRole('region').evaluateAll(els => els.map(el => `${el.getAttribute('aria-label')}: ${el.querySelectorAll('li').length}`));
      note(`review dialog: ${JSON.stringify(text.slice(0, 600))}`);
      note(`review groups: ${regions.join(' | ')}`);
      const api10 = [];
      for (const c of (await api('GET', `${env.api}/api/cms/collections`)).data) {
        const rs = (await api('GET', `${col(c.id)}?limit=1000`)).data?.records || [];
        const q = rs.filter(r => r.publishStatus === 'queued_to_publish').length;
        if (q) api10.push(`${c.label} queued items: ${q}`);
      }
      check(JSON.stringify(regions.sort()) === JSON.stringify(api10.sort()), `review groups match the API queue per collection (${api10.join(' | ')})`);
      check(/Queued items become the live versions/.test(text) && /Drafts that are not queued stay as they are/.test(text), 'review explains what publishing does and does not touch');
      await p.screenshot({ path: `${out}/${env.tag}-pub-review-dialog.png` });
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      await dlg.waitFor({ state: 'hidden' });
      check(forbidden.length === 0, 'Cancel sends no publish request');
    });

    // 2. Rich-text FAQ: autosaved draft leaves the public route untouched; revert.
    await step('faq-draft', async () => {
      const faqs = (await api('GET', `${col('faqs')}?limit=200`)).data.records;
      const sameAsLive = r => Object.keys({ ...r.values, ...r.liveValues }).every(k => (r.values[k] ?? '') === (r.liveValues?.[k] ?? ''));
      const target = faqs.find(r => r.publishStatus === 'published' && r.liveValues && sameAsLive(r));
      const liveBefore = (await pub('faqs')).find(r => r.id === target.id);
      await p.getByRole('button', { name: /^FAQs\s+\d+$/ }).click();
      await p.getByRole('gridcell', { name: target.values.question, exact: true }).click();
      const answer = p.getByRole('textbox', { name: 'Answer', exact: true });
      await answer.waitFor();
      await answer.click();
      await p.keyboard.press('ControlOrMeta+End');
      await p.keyboard.type(' QA draft-only sentence.');
      await statusIs('Saved');
      await p.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
      const draft = await rec('faqs', target.id);
      const liveAfter = (await pub('faqs')).find(r => r.id === target.id);
      check(draft.publishStatus === 'draft' && String(draft.values.answer).includes('QA draft-only sentence.'), 'autosaved FAQ edit is a draft on the server');
      check(JSON.stringify(liveAfter) === JSON.stringify(liveBefore), 'public content route serves the unchanged live FAQ during the draft');
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      const back = await rec('faqs', target.id);
      check(back.publishStatus === 'published' && back.values.answer === target.values.answer, 'revert restores the FAQ answer and published status');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 3. Article category fixture through every state.
    await step('states', async () => {
      const queuedOthers = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (queuedOthers.length) { note(`article-categories queue not empty (${queuedOthers.length}); state walk skipped`); return; }
      const name = `QA review states ${stamp}`;
      const fx = (await api('POST', col('article-categories'), { values: { name, slug: `qa-review-states-${stamp}`, description: 'Live description.' } })).data;
      created.push(['article-categories', fx.id]);
      await api('POST', `${env.api}/api/cms/collections/article-categories/status`, { recordIds: [fx.id], publishStatus: 'queued_to_publish' });
      const pr = await (await p.request.post(`${env.api}/api/cms/publish`, { headers, data: { collectionId: 'article-categories' } })).json();
      check(pr.ok && pr.data.published === 1, 'fixture promoted with a collection-scoped publish (only it was queued)');
      await p.reload();
      await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
      await p.getByRole('gridcell', { name, exact: true }).click();
      const desc = p.getByRole('textbox', { name: 'Description', exact: true });
      await desc.waitFor();
      let s = await editorState();
      note(`published clean: ${JSON.stringify(s)}`);
      check(s.primary === 0 && /Live site is up to date/.test(s.live) && JSON.stringify(s.menu) === '["Unpublish"]', 'published & clean: no primary, Unpublish in menu');
      await desc.fill('Draft description.');
      await statusIs('Saved');
      await p.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
      s = await editorState();
      note(`draft with live: ${JSON.stringify(s)}`);
      check(s.primary === 1 && s.revert === 1 && JSON.stringify(s.menu) === '["Unpublish"]', 'draft with live: Queue to publish primary, Revert offered, Unpublish in menu');
      check((await pub('article-categories')).find(r => r.id === fx.id)?.values.description === 'Live description.', 'public route still serves the live description');
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.waitForFunction(() => !document.querySelector('header button') || true);
      await p.waitForTimeout(1200);
      s = await editorState();
      note(`queued with live: ${JSON.stringify(s)}`);
      check((await rec('article-categories', fx.id)).publishStatus === 'queued_to_publish', 'queued on the server');
      check(s.primary === 0 && JSON.stringify(s.menu) === '["Move back to draft","Unpublish"]', 'queued with a live version: no primary; menu = Move back to draft + Unpublish');
      check(s.revert === 1, 'queued with a live version still offers Revert to live version');
      check((await pub('article-categories')).find(r => r.id === fx.id)?.values.description === 'Live description.', 'queueing does not change the public route');
      await p.screenshot({ path: `${out}/${env.tag}-pub-queued-with-live.png` });
      const qd = await p.getByRole('button', { name: 'Publish site', exact: true }).getAttribute('aria-description');
      note(`Publish site after queueing: ${qd}`);
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Move back to draft', exact: true }).click();
      await p.waitForTimeout(1200);
      check((await rec('article-categories', fx.id)).publishStatus === 'draft', 'Move back to draft → draft (still live)');
      // Unpublish from a draft: draft values kept, live snapshot gone.
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      note(`unpublish dialog: ${JSON.stringify(await dlg.innerText())}`);
      check(/Revert to live version/.test(await dlg.innerText()), 'unpublish dialog distinguishes unpublish from reverting a draft');
      await dlg.getByRole('button', { name: 'Unpublish', exact: true }).click();
      await p.waitForTimeout(1500);
      const un = await rec('article-categories', fx.id);
      check(un.publishStatus === 'not_published' && un.values.description === 'Draft description.' && !un.liveValues, 'unpublish keeps the draft values and drops the live snapshot');
      check(!(await pub('article-categories')).some(r => r.id === fx.id), 'unpublished record leaves the public route');
      s = await editorState();
      note(`after unpublish: ${JSON.stringify(s)}`);
      check(s.primary === 1 && s.revert === 0 && s.menu.length === 0 && /Not on the live site/.test(s.live), 'unpublished: Queue to publish only, no Revert, "Not on the live site"');
      // Delete a LIVE record from the editor: does the confirmation say it is live?
      await api('POST', `${env.api}/api/cms/collections/article-categories/status`, { recordIds: [fx.id], publishStatus: 'queued_to_publish' });
      const queuedNow = (await api('GET', `${col('article-categories')}?limit=500`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (queuedNow.length === 1) {
        await p.request.post(`${env.api}/api/cms/publish`, { headers, data: { collectionId: 'article-categories' } });
        await p.reload();
        await p.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
        await p.getByRole('gridcell', { name, exact: true }).click();
        await desc.waitFor();
        check((await pub('article-categories')).some(r => r.id === fx.id), 'fixture live again');
        await p.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
        const del = p.getByRole('alertdialog');
        await del.waitFor();
        const delText = await del.innerText();
        note(`delete dialog for a LIVE record: ${JSON.stringify(delText)}`);
        check(/live|site|published/i.test(delText), 'deleting a live record warns that it is on the live site');
        await p.screenshot({ path: `${out}/${env.tag}-pub-delete-live.png` });
        await del.getByRole('button', { name: 'Delete', exact: true }).click();
        await p.waitForTimeout(1200);
        const stillPublic = (await pub('article-categories')).some(r => r.id === fx.id);
        note(`after deleting the live record, public route still lists it: ${stillPublic} (no publish was run)`);
      }
    });
    check(forbidden.length === 0 || forbidden.length === 0, 'no UI publish request was sent');
    return { tag: env.tag, log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
