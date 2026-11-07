// Round-1 settings-race characterisation (docs/reviews/cms-workflow-audit/browser/settings-races.js),
// parameterised for round 2. Settings keep explicit Save in round 2, so the
// assertions are unchanged. Configure with globalThis.CMS_AUDIT_ENV (see
// async-races.js); defaults target the original built preview (5186 / 5185).
// Always runs in an isolated browser context.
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
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  try {
    await page.goto(`${env.cms}/`);
    // The dev server boots slower than the built preview: wait for the login form or the workspace.
    await Promise.race([
      page.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
      page.getByRole('button', { name: /^Publish site/ }).waitFor().catch(() => {})
    ]);
    if (await page.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await page.getByRole('textbox', { name: 'Email', exact: true }).fill(env.email);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(env.password);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Page', exact: true }).waitFor();
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    const headers = { Authorization: `Bearer ${token}` };
    const base = `${env.api}/api/cms/collections/page-settings/records`;
    const createdIds = [];
    const routes = [];
    const releases = [];
    const make = async suffix => {
      const response = await page.request.post(base, { headers, data: { values: { pageName: `Async page ${suffix}`, pagePath: `/async-review-${suffix.toLowerCase()}-${Date.now()}` } } });
      const body = await response.json();
      if (!body.ok) throw new Error(JSON.stringify(body));
      createdIds.push(body.data.id);
      return body.data;
    };
    const a = await make('A');
    const b = await make('B');
    try {
      await page.getByRole('button', { name: 'Page', exact: true }).click();
      await page.getByRole('button', { name: /^Async page A\s/ }).click();
      let releaseSave;
      const saveHold = new Promise(resolve => { releaseSave = resolve; releases.push(resolve); });
      let saveIntercepted;
      const saveStarted = new Promise(resolve => { saveIntercepted = resolve; });
      const savePattern = `**/api/cms/collections/page-settings/records/${a.id}`;
      const saveHandler = async route => {
        if (route.request().method() !== 'PUT') return route.continue();
        const response = await route.fetch();
        saveIntercepted();
        await saveHold;
        await route.fulfill({ response }).catch(() => {});
      };
      await page.route(savePattern, saveHandler); routes.push([savePattern, saveHandler]);
      await page.getByRole('textbox', { name: 'Page name', exact: true }).fill('Async page A saved');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await saveStarted;
      await page.getByRole('button', { name: /^Async page B\s/ }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
      await page.getByRole('textbox', { name: 'Page name', exact: true }).fill('Async page B unsaved');
      const saved = page.waitForResponse(response => response.url().endsWith(`/records/${a.id}`) && response.request().method() === 'PUT');
      releaseSave(); await saved;
      await page.waitForTimeout(100);
      check(await page.getByRole('textbox', { name: 'Page name', exact: true }).inputValue() === 'Async page B unsaved', 'late page A save preserves page B values');
      await page.getByRole('button', { name: /^Async page A\s/ }).click();
      await page.getByRole('alertdialog').waitFor();
      check(await page.getByRole('alertdialog').count() === 1, 'late page A save preserves B dirty navigation guard');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.screenshot({ path: `${env.out}/${env.tag}-race-settings-save.png` });
      await page.unroute(savePattern, saveHandler);

      await page.getByRole('button', { name: /^Async page A\s/ }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
      const currentA = (await (await page.request.get(`${base}/${a.id}`, { headers })).json()).data;
      const changed = await (await page.request.put(`${base}/${a.id}`, { headers, data: { expectedModifiedAt: currentA.modifiedAt, record: { ...currentA, values: { ...currentA.values, metaTitle: 'Concurrent saved title' } } } })).json();
      check(changed.ok, 'concurrent local page update succeeds');
      await page.getByRole('textbox', { name: 'Meta title', exact: true }).fill('Stale local title');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      await page.getByRole('button', { name: 'Reload latest', exact: true }).waitFor();
      let releaseReload;
      const reloadHold = new Promise(resolve => { releaseReload = resolve; releases.push(resolve); });
      let reloadIntercepted;
      const reloadStarted = new Promise(resolve => { reloadIntercepted = resolve; });
      const reloadPattern = `**/api/cms/collections/page-settings/records/${a.id}`;
      const reloadHandler = async route => {
        if (route.request().method() !== 'GET') return route.continue();
        const response = await route.fetch(); reloadIntercepted(); await reloadHold; await route.fulfill({ response }).catch(() => {});
      };
      await page.route(reloadPattern, reloadHandler); routes.push([reloadPattern, reloadHandler]);
      await page.getByRole('button', { name: 'Reload latest', exact: true }).click();
      // If the recovery action asks for confirmation, explicitly accept it.
      if (await page.getByRole('alertdialog').count()) await page.getByRole('alertdialog').getByRole('button', { name: 'Reload latest', exact: true }).click();
      await reloadStarted;
      await page.getByRole('button', { name: /^Async page B\s/ }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
      await page.getByRole('textbox', { name: 'Page name', exact: true }).fill('Async page B during reload');
      const reloaded = page.waitForResponse(response => response.url().endsWith(`/records/${a.id}`) && response.request().method() === 'GET');
      releaseReload(); await reloaded; await page.waitForTimeout(100);
      check(await page.getByRole('textbox', { name: 'Page name', exact: true }).inputValue() === 'Async page B during reload', 'late page A reload cannot replace page B edits');
      await page.getByRole('button', { name: /^Async page A\s/ }).click();
      await page.getByRole('alertdialog').waitFor();
      check(await page.getByRole('alertdialog').count() === 1, 'late page A reload keeps B dirty navigation guard');
      await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
      await page.screenshot({ path: `${env.out}/${env.tag}-race-settings-reload.png` });
      return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
    } finally {
      for (const release of releases) release();
      for (const [pattern, handler] of routes) await page.unroute(pattern, handler).catch(() => {});
      for (const id of createdIds) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    }
  } finally {
    await ctx.close();
  }
}
