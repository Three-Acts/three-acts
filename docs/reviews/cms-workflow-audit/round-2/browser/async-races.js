// Round-1 async-race characterisation (docs/reviews/cms-workflow-audit/browser/async-races.js),
// parameterised for round 2. Run with `npm run test:browser -- async-races`: the runner
// supplies env (addresses, output folder and the shared sign-in and navigation helpers).
// Always runs in an isolated browser context.
// Semantics are unchanged from round 1 for explicit-save editors. It detects
// the save model: on an autosaving collection there is no "Save" button, a
// save is started with Ctrl+S (save now), leaving a record waits for its
// in-flight save (flush) instead of offering Discard, and the dirty-guard
// checks become "the edit reached the server" checks.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5186',
    api: 'http://localhost:5185',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'baseline',
    email: 'race-review@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const statusText = () => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(el => el.textContent));
  const saved = () => page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => /^Saved/.test(el.textContent)));
  const saveNow = async () => {
    const button = page.getByRole('button', { name: 'Save', exact: true });
    if (await button.count()) await button.click();
    else await page.keyboard.press('Control+s');
  };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  try {
    await env.stubPublishing(page);
    const { headers } = await env.signIn(page, { email: env.email, password: env.password });
    const base = `${env.api}/api/cms/collections/articles/records`;
    const categoriesBase = `${env.api}/api/cms/collections/article-categories/records`;
    const createdIds = [];
    const createdCategoryIds = [];
    const make = async suffix => {
      const response = await page.request.post(base, { headers, data: { values: { title: `Async review ${suffix}`, slug: `async-review-${suffix.toLowerCase()}-${Date.now()}`, excerpt: 'Isolated async safety fixture.', body: 'Initial fixture body.' } } });
      const body = await response.json();
      if (!body.ok) throw new Error(JSON.stringify(body));
      createdIds.push(body.data.id);
      return body.data;
    };
    // Polls the API (autosave lands after its ~1 s debounce).
    const serverEventually = async (id, predicate) => {
      let record;
      for (let attempt = 0; attempt < 40; attempt++) {
        record = (await (await page.request.get(`${base}/${id}`, { headers })).json()).data;
        if (predicate(record)) return record;
        await page.waitForTimeout(250);
      }
      return record;
    };
    const routes = [];
    const releases = [];
    try {
      // Fixtures are made inside the try so a failed setup still deletes what it made.
      const a = await make('A');
      const b = await make('B');
      // Since 1fac884 a publish refreshes the open record only when it published
      // something. Rebuilding alone never refreshes. One queued fixture keeps the
      // run a publish whatever the shared store's queue holds; the publish itself
      // is still simulated, so nothing goes live, and the fixture is deleted after.
      const category = await (await page.request.post(categoriesBase, { headers, data: { values: { name: `Async review queue ${Date.now()}`, slug: `async-review-queue-${Date.now()}` } } })).json();
      if (!category.ok) throw new Error(JSON.stringify(category));
      createdCategoryIds.push(category.data.id);
      const queued = await (await page.request.post(`${env.api}/api/cms/collections/article-categories/status`, { headers, data: { recordIds: [category.data.id], publishStatus: 'queued_to_publish' } })).json();
      if (!queued.ok) throw new Error(JSON.stringify(queued));
      await page.reload();
      const articles = await env.openCollection(page, 'Articles');
      await articles.getByRole('gridcell', { name: 'Async review A', exact: true }).click();
      const autosaves = await page.getByRole('button', { name: 'Save', exact: true }).count() === 0;
      let releaseSave;
      const saveHold = new Promise(resolve => { releaseSave = resolve; releases.push(resolve); });
      let saveIntercepted;
      const saveStarted = new Promise(resolve => { saveIntercepted = resolve; });
      // A draft PUT can include journal delivery options in its query.
      const savePattern = url => url.pathname === `/api/cms/collections/articles/records/${a.id}`;
      let aPuts = 0;
      const saveHandler = async route => {
        try {
          if (route.request().method() !== 'PUT') return await route.continue();
          aPuts += 1;
          const response = await route.fetch();
          saveIntercepted();
          await saveHold;
          await route.fulfill({ response });
        } catch {
          // The route was released by unroute/cleanup; nothing to assert here.
        }
      };
      await page.route(savePattern, saveHandler); routes.push([savePattern, saveHandler]);
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Async review A saved');
      await saveNow();
      await saveStarted;
      await page.getByRole('button', { name: 'Async review B', exact: true }).click();
      const openedB = () => page.waitForFunction(() => [...document.querySelectorAll('input')].some(el => el.value === 'Async review B'));
      if (autosaves) {
        // Autosave: leaving A waits for A's in-flight save (it is flushed, never
        // discarded), so A's late response can only land while A is still open.
        await page.waitForTimeout(400);
        check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === 'Async review A saved' && await page.getByRole('alertdialog').count() === 0, 'navigation waits for the in-flight A save instead of discarding it');
        releaseSave();
        await openedB();
      } else {
        // The explicit-save editor asks to discard; the late A response must not touch B.
        await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
        await openedB();
      }
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Async review B unsaved');
      if (!autosaves) releaseSave();
      await page.waitForFunction(() => ![...document.querySelectorAll('button, [role="status"]')].some(el => el.textContent === 'Saving…'));
      await page.waitForTimeout(150);
      check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === 'Async review B unsaved', 'late A save preserves B values');
      if (autosaves) {
        // Under autosave the guard is the flush: B's edit must reach the server, and A's held save must not land on B.
        const serverB = await serverEventually(b.id, record => record.values.title === 'Async review B unsaved');
        const serverA = (await (await page.request.get(`${base}/${a.id}`, { headers })).json()).data;
        check(serverB.values.title === 'Async review B unsaved' && serverA.values.title === 'Async review A saved', 'late A save preserves B dirty baseline (autosave flushes B, A keeps its own value)');
      } else {
        await page.getByRole('button', { name: 'Back to table', exact: true }).click();
        await page.getByRole('alertdialog').waitFor();
        check(await page.getByRole('alertdialog').count() === 1, 'late A save preserves B dirty baseline and navigation guard');
        await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
      }
      await page.screenshot({ path: `${env.out}/${env.tag}-race-save-baseline.png` });
      await page.unroute(savePattern, saveHandler);
      if (!autosaves) {
        await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
        await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes', exact: true }).click();
      }
      await saved();

      // Simulate only the promotion/deploy response to isolate the refresh race;
      // no global queue or external deployment is mutated by this scenario.
      let releaseRefresh;
      const refreshHold = new Promise(resolve => { releaseRefresh = resolve; releases.push(resolve); });
      let refreshIntercepted;
      const refreshStarted = new Promise(resolve => { refreshIntercepted = resolve; });
      let interceptRefresh = false;
      const refreshPattern = url => url.pathname === `/api/cms/collections/articles/records/${b.id}`;
      const refreshHandler = async route => {
        try {
          if (!interceptRefresh || route.request().method() !== 'GET') return await route.continue();
          const response = await route.fetch();
          refreshIntercepted();
          await refreshHold;
          await route.fulfill({ response });
        } catch {
          // Released by cleanup.
        }
      };
      const publishPattern = '**/api/cms/publish';
      // Reports one published item so the run refreshes the open record (1fac884: only a publish that published refreshes).
      const publishHandler = route => route.fulfill({ json: { ok: true, data: { published: 1 } } });
      const deployPattern = '**/api/deploy';
      const deployHandler = route => route.fulfill({ json: { ok: true, data: { triggered: false, state: 'unconfigured', triggeredAt: new Date().toISOString(), message: 'Isolated async review; no deployment requested.' } } });
      await page.route(refreshPattern, refreshHandler); routes.push([refreshPattern, refreshHandler]);
      await page.route(publishPattern, publishHandler); routes.push([publishPattern, publishHandler]);
      await page.route(deployPattern, deployHandler); routes.push([deployPattern, deployHandler]);
      // The top bar's Publish opens the "Publish site" panel (the "Review publication" dialog when this script was written).
      await page.getByRole('button', { name: 'Publish site', exact: true }).click();
      const publishPanel = page.getByRole('dialog', { name: 'Publish site', exact: true });
      await publishPanel.waitFor();
      await publishPanel.getByRole('button', { name: /^Queued changes/ }).waitFor();
      // Only the production path consumes the queue and refreshes the editor.
      await publishPanel.getByRole('checkbox', { name: 'Staging' }).uncheck();
      await publishPanel.getByRole('checkbox', { name: 'Production' }).check();
      const confirmPublish = publishPanel.getByRole('button', { name: 'Publish', exact: true });
      interceptRefresh = true;
      await confirmPublish.click();
      await refreshStarted;
      await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Typed during publication refresh');
      const refreshed = page.waitForResponse(response => refreshPattern(new URL(response.url())) && response.request().method() === 'GET');
      releaseRefresh();
      await refreshed;
      await page.waitForTimeout(100);
      // Explicit-save editor: dirty indicator. Autosave editor: either still dirty or already saving the typed value.
      if (autosaves) await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => /^(Unsaved changes|Saving…|Saved)/.test(el.textContent)));
      else await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === 'Unsaved changes'));
      check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === 'Typed during publication refresh', 'publication refresh preserves in-flight typing');
      if (autosaves) {
        const serverB = await serverEventually(b.id, record => record.values.title === 'Typed during publication refresh');
        check(serverB.values.title === 'Typed during publication refresh', 'publication refresh retains the edit (autosave persisted it)');
      } else {
        await page.getByRole('button', { name: 'Back to table', exact: true }).click();
        await page.getByRole('alertdialog').waitFor();
        check(await page.getByRole('alertdialog').count() === 1, 'publication refresh retains dirty guard');
        await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
      }
      await page.unroute(refreshPattern, refreshHandler);
      await page.unroute(publishPattern, publishHandler);
      await page.unroute(deployPattern, deployHandler);
      if (autosaves) await page.getByRole('button', { name: 'Back to table', exact: true }).click();

      let releaseCreate;
      const createHold = new Promise(resolve => { releaseCreate = resolve; releases.push(resolve); });
      let createIntercepted;
      const createStarted = new Promise(resolve => { createIntercepted = resolve; });
      const createPattern = '**/api/cms/collections/articles/records';
      const createHandler = async route => {
        try {
          if (route.request().method() !== 'POST') return await route.continue();
          const response = await route.fetch();
          const body = await response.json();
          if (body.ok) createdIds.push(body.data.id);
          createIntercepted();
          await createHold;
          await route.fulfill({ response });
        } catch {
          // Released by cleanup.
        }
      };
      await page.route(createPattern, createHandler); routes.push([createPattern, createHandler]);
      await page.getByRole('button', { name: 'New Article', exact: true }).click();
      await createStarted;
      await env.openCollection(page, 'Authors');
      releaseCreate();
      await page.waitForTimeout(500);
      check(await page.getByRole('grid', { name: 'Authors table', exact: true }).count() === 1, 'late article creation leaves Authors collection active');
      check(await page.getByRole('textbox', { name: 'Title', exact: true }).count() === 0, 'late create cannot install article draft in Authors editor');
      await page.screenshot({ path: `${env.out}/${env.tag}-race-create-navigation.png` });
      return { env: { cms: env.cms, api: env.api, tag: env.tag }, saveModel: autosaves ? 'autosave' : 'explicit', results, putsForA: aPuts, finalStatus: await statusText() };
    } finally {
      for (const release of releases) release();
      await page.waitForTimeout(200);
      for (const [pattern, handler] of routes) await page.unroute(pattern, handler).catch(() => {});
      for (const id of createdIds) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
      for (const id of createdCategoryIds) await page.request.delete(`${categoriesBase}/${id}`, { headers }).catch(() => {});
    }
  } finally {
    await ctx.close();
  }
}
