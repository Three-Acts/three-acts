// Final functional review (round 2), area 4: publishing safety & clarity.
// Promotion uses collection-scoped publishes on article-categories and authors,
// each only after the script checks that collection's queue holds nothing but
// its own fixture. Every /api/deploy request is aborted. The Publish site
// dialog is opened and cancelled only. Fixtures are "QA final" and deleted.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'final' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-final';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const uiPublish = [];
  p.on('request', r => { if (/\/api\/cms\/publish$/.test(r.url())) uiPublish.push(r.url()); });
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
  const queueOf = async c => (await api('GET', `${col(c)}?limit=1000`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
  const promoteOnly = async (c, id) => {
    const q = await queueOf(c);
    if (q.length !== 1 || q[0].id !== id) { note(`${c} queue holds others (${q.map(r => r.id).join(', ')}); promotion skipped`); return false; }
    const r = await api('POST', `${env.api}/api/cms/publish`, { collectionId: c });
    return r.ok && r.data.published === 1;
  };
  const header = () => p.locator('header').filter({ has: p.getByRole('button', { name: 'Back to table', exact: true }) });
  const menuItems = async () => {
    const trigger = p.getByRole('button', { name: 'More publish options', exact: true });
    if (!(await trigger.count())) return [];
    await trigger.click();
    await p.getByRole('menuitem').first().waitFor();
    const items = await p.getByRole('menuitem').allInnerTexts();
    await p.keyboard.press('Escape');
    await p.getByRole('menu').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
    return items;
  };
  const state = async () => ({
    primary: await header().getByRole('button', { name: 'Queue to publish', exact: true }).count(),
    live: (await p.getByText(/Live site is up to date|Draft changes — live site unchanged|Queued — |Not on the live site/).allInnerTexts()).join(' | '),
    revert: await p.getByRole('button', { name: 'Revert to live version', exact: true }).count(),
    menu: await menuItems()
  });
  const openIn = async (sidebar, name) => {
    await p.getByRole('button', { name: new RegExp(`^${sidebar}\\s+\\d+$`) }).click();
    await p.getByRole('grid').first().waitFor();
    await p.getByRole('gridcell', { name, exact: true }).click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(400);
  };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-final@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    // 1. Review dialog (open + Cancel only).
    await step('review-dialog', async () => {
      const btn = p.getByRole('button', { name: /^Publish site/ });
      await btn.click();
      const dlg = p.getByRole('dialog');
      await dlg.waitFor();
      await dlg.getByRole('region').first().waitFor({ timeout: 10000 }).catch(() => {});
      const text = await dlg.innerText();
      const regions = await dlg.getByRole('region').evaluateAll(els => els.map(el => `${el.getAttribute('aria-label')}: ${el.querySelectorAll('li').length}`));
      note(`review groups: ${regions.join(' | ')}`);
      const expected = [];
      for (const c of (await api('GET', `${env.api}/api/cms/collections`)).data) {
        const q = (await queueOf(c.id)).length;
        if (q) expected.push(`${c.label} queued items: ${q}`);
      }
      check(JSON.stringify([...regions].sort()) === JSON.stringify([...expected].sort()), `review groups match the API queue per collection (${expected.join(' | ')})`);
      check(/Queued items become the live versions/.test(text) && /Drafts that are not queued stay as they are/.test(text), 'the review says what publishing changes and what it leaves');
      await p.screenshot({ path: `${out}/${env.tag}-pub-review-dialog.png` });
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      await dlg.waitFor({ state: 'hidden' });
      check(uiPublish.length === 0, 'Cancel sends no publish request');
    });

    // 2. A draft never reaches the public route, which reports publishStatus "published".
    await step('draft-invisible', async () => {
      const faqs = (await api('GET', `${col('faqs')}?limit=200`)).data.records;
      const same = r => Object.keys({ ...r.values, ...r.liveValues }).every(k => (r.values[k] ?? '') === (r.liveValues?.[k] ?? ''));
      const target = faqs.filter(r => r.publishStatus === 'published' && r.liveValues && same(r)).at(-1);
      const before = (await pub('faqs')).find(r => r.id === target.id);
      await openIn('FAQs', target.values.question);
      const answer = p.getByRole('textbox', { name: 'Answer', exact: true });
      await answer.click();
      await p.keyboard.press('ControlOrMeta+End');
      await p.keyboard.type(' QA final draft-only sentence.');
      await statusIs('Saved');
      await p.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
      const draft = await rec('faqs', target.id);
      const after = (await pub('faqs')).find(r => r.id === target.id);
      check(draft.publishStatus === 'draft' && String(draft.values.answer).includes('QA final draft-only'), 'the autosaved edit is a draft on the server');
      check(JSON.stringify(after.values) === JSON.stringify(before.values), 'the public route serves the unchanged live values');
      check(after.publishStatus === 'published', `the public route reports publishStatus "${after.publishStatus}" for the draft`);
      note(`public modifiedAt before ${before.modifiedAt} / during draft ${after.modifiedAt}${before.modifiedAt !== after.modifiedAt ? ' (CHANGED by a private draft)' : ''}`);
      check(before.modifiedAt === after.modifiedAt, 'the public modifiedAt does not change because of a private draft');
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      const dlg = p.getByRole('alertdialog');
      note(`revert dialog: ${JSON.stringify(await dlg.innerText())}`);
      await dlg.getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      const back = await rec('faqs', target.id);
      check(back.publishStatus === 'published' && back.values.answer === target.values.answer, 'Revert restores the rich-text answer and the published status');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 3. Fixture category through every state: contextual actions, unpublish vs draft, live-slug warning, delete live.
    await step('states', async () => {
      const name = `QA final states ${stamp}`;
      const fx = (await api('POST', col('article-categories'), { values: { name, slug: `qa-final-states-${stamp}`, description: 'Live description.' } })).data;
      created.push(['article-categories', fx.id]);
      await p.reload();
      await openIn('Article categories', name);
      const desc = p.getByRole('textbox', { name: 'Description', exact: true });
      let s = await state();
      note(`not published: ${JSON.stringify(s)}`);
      check(s.primary === 1 && s.menu.length === 0 && /Not on the live site/.test(s.live), 'never published: Queue to publish only, "Not on the live site"');
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      s = await state();
      note(`queued, no live: ${JSON.stringify(s)}`);
      check(s.primary === 0 && JSON.stringify(s.menu) === '["Move to draft"]' && s.revert === 0, 'queued without a live version: no primary; menu = Move to draft');
      check(await promoteOnly('article-categories', fx.id), 'fixture promoted with a collection-scoped publish');
      await p.reload();
      await openIn('Article categories', name);
      s = await state();
      note(`published clean: ${JSON.stringify(s)}`);
      check(s.primary === 0 && /Live site is up to date/.test(s.live) && JSON.stringify(s.menu) === '["Unpublish"]', 'published & clean: no primary; menu = Unpublish');
      await desc.fill('Draft description.');
      await statusIs('Saved');
      await p.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
      s = await state();
      note(`draft with live: ${JSON.stringify(s)}`);
      check(s.primary === 1 && s.revert === 1 && JSON.stringify(s.menu) === '["Unpublish"]', 'draft with live: Queue primary, Revert offered, Unpublish in menu');
      check((await pub('article-categories')).find(r => r.id === fx.id)?.values.description === 'Live description.', 'public route still serves the live description');
      // Live slug change warning.
      const slug = p.getByRole('textbox', { name: 'Slug', exact: true });
      await slug.fill(`qa-final-states-${stamp}-moved`);
      await p.waitForTimeout(300);
      const warn = await p.getByText(/This is live at/).count();
      check(warn === 1 && await p.getByText(/add a redirect/i).count() >= 1, 'changing a live slug warns and points to Redirects');
      await slug.fill(`qa-final-states-${stamp}`);
      await statusIs('Saved');
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      s = await state();
      note(`queued with live: ${JSON.stringify(s)}`);
      check(s.primary === 0 && JSON.stringify(s.menu) === '["Move to draft","Unpublish"]' && s.revert === 1, 'queued with live: menu = Move to draft + Unpublish; Revert offered');
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Move to draft', exact: true }).click();
      await p.waitForTimeout(1000);
      let r = await rec('article-categories', fx.id);
      check(r.publishStatus === 'draft' && r.liveValues?.description === 'Live description.', 'Move to draft keeps the live snapshot');
      // Unpublish from a draft.
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      const ut = await dlg.innerText();
      note(`unpublish dialog: ${JSON.stringify(ut)}`);
      check(/Revert to live version/.test(ut), 'the Unpublish dialog points to Revert as the alternative');
      await dlg.getByRole('button', { name: 'Unpublish', exact: true }).click();
      await p.waitForTimeout(1200);
      r = await rec('article-categories', fx.id);
      check(r.publishStatus === 'not_published' && r.values.description === 'Draft description.' && !r.liveValues, 'Unpublish keeps the draft values and drops the live snapshot');
      check(!(await pub('article-categories')).some(x => x.id === fx.id), 'the unpublished record leaves the public route');
      s = await state();
      check(s.primary === 1 && s.revert === 0 && s.menu.length === 0 && /Not on the live site/.test(s.live), 'unpublished: Queue to publish only, no Revert');
      // Make it live again, then Delete from the editor.
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      if (await promoteOnly('article-categories', fx.id)) {
        await p.reload();
        await openIn('Article categories', name);
        await p.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
        const del = p.getByRole('alertdialog');
        await del.waitFor();
        const dt = await del.innerText();
        note(`delete dialog (live): ${JSON.stringify(dt)}`);
        check(/is live on the site/.test(dt) && /Unpublish instead/.test(dt), 'deleting a live record warns that it is live and points to Unpublish');
        await p.screenshot({ path: `${out}/${env.tag}-pub-delete-live.png` });
        await del.getByRole('button', { name: 'Delete', exact: true }).click();
        await p.waitForTimeout(1200);
        note(`after deleting the live record, public route lists it: ${(await pub('article-categories')).some(x => x.id === fx.id)}`);
      }
    });

    // 4. Revert to live across field types: an author fixture (text, textarea, image, slug).
    await step('revert-author', async () => {
      const svg = fill => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="${fill}"/></svg>`);
      const name = `QA final author ${stamp}`;
      const au = (await api('POST', col('authors'), { values: { name, slug: `qa-final-author-${stamp}`, bio: 'Live bio.', role: 'Live role', email: `qa-final-${stamp}@example.test` } })).data;
      created.push(['authors', au.id]);
      await p.reload();
      await openIn('Authors', name);
      await p.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: `qa-avatar-live-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#a33') });
      await p.getByRole('textbox', { name: `Alt text for qa-avatar-live-${stamp}.svg` }).waitFor({ timeout: 15000 });
      await statusIs('Saved');
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      if (!(await promoteOnly('authors', au.id))) return;
      const live = await rec('authors', au.id);
      await p.reload();
      await openIn('Authors', name);
      await p.getByRole('textbox', { name: 'Role', exact: true }).fill('Draft role');
      await p.getByRole('textbox', { name: 'Bio', exact: true }).fill('Draft bio.');
      await p.getByRole('button', { name: /Remove|Replace/ }).first().click().catch(() => {});
      await p.waitForTimeout(400);
      const fileInput = p.locator('input[type=file][accept="image/*"]').first();
      if (await fileInput.count()) await fileInput.setInputFiles({ name: `qa-avatar-draft-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#3a3') });
      await p.waitForTimeout(1500);
      await statusIs('Saved');
      await p.waitForTimeout(800);
      const drafted = await rec('authors', au.id);
      note(`author draft avatar: ${String(drafted.values.avatar).slice(0, 90)}`);
      check(drafted.publishStatus === 'draft' && drafted.values.role === 'Draft role', 'author edits saved as a draft');
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      const reverted = await rec('authors', au.id);
      check(reverted.publishStatus === 'published' && reverted.values.role === live.values.role && reverted.values.bio === live.values.bio && reverted.values.avatar === live.values.avatar, 'Revert restores text, textarea and image values and the published status');
      check(await p.getByRole('textbox', { name: 'Role', exact: true }).inputValue() === 'Live role', 'the editor shows the reverted values');
      // Unpublish the fixture so nothing of ours stays live.
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Unpublish', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Unpublish', exact: true }).click();
      await p.waitForTimeout(1000);
    });
    check(uiPublish.length === 0, 'no UI publish request was sent by this script');
    return { log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
