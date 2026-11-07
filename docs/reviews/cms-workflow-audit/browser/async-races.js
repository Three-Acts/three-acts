async page => {
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); console.log(`PASS ${message}`); };
  const saved = () => page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === 'Saved'));
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('http://localhost:5186/');
  if (await page.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
    await page.getByRole('textbox', { name: 'Email', exact: true }).fill('race-review@example.test');
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill('audit-local');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
  }
  await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
  const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
  const headers = { Authorization: `Bearer ${token}` };
  const base = 'http://localhost:5185/api/cms/collections/articles/records';
  const createdIds = [];
  const make = async suffix => {
    const response = await page.request.post(base, { headers, data: { values: { title: `Async review ${suffix}`, slug: `async-review-${suffix.toLowerCase()}-${Date.now()}`, excerpt: 'Isolated async safety fixture.', body: 'Initial fixture body.' } } });
    const body = await response.json();
    if (!body.ok) throw new Error(JSON.stringify(body));
    createdIds.push(body.data.id);
    return body.data;
  };
  const a = await make('A');
  const b = await make('B');
  const routes = [];
  const releases = [];
  try {
    await page.reload();
    await page.getByRole('gridcell', { name: 'Async review A', exact: true }).click();
    let releaseSave;
    const saveHold = new Promise(resolve => { releaseSave = resolve; releases.push(resolve); });
    let saveIntercepted;
    const saveStarted = new Promise(resolve => { saveIntercepted = resolve; });
    const savePattern = `**/api/cms/collections/articles/records/${a.id}`;
    const saveHandler = async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const response = await route.fetch();
      saveIntercepted();
      await saveHold;
      await route.fulfill({ response });
    };
    await page.route(savePattern, saveHandler); routes.push([savePattern, saveHandler]);
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Async review A saved');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await saveStarted;
    await page.getByRole('button', { name: 'Async review B', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Async review B unsaved');
    releaseSave();
    await page.getByRole('button', { name: 'Save', exact: true }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => document.querySelector('button') && ![...document.querySelectorAll('button')].some(el => el.textContent === 'Saving…'));
    check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === 'Async review B unsaved', 'late A save preserves B values');
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('alertdialog').waitFor();
    check(await page.getByRole('alertdialog').count() === 1, 'late A save preserves B dirty baseline and navigation guard');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.screenshot({ path: 'output/playwright/cms-workflow-audit/race-save-baseline.png' });
    await page.unroute(savePattern, saveHandler);
    await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard changes', exact: true }).click();
    await saved();

    // Simulate only the promotion/deploy response to isolate the refresh race;
    // no global queue or external deployment is mutated by this scenario.
    let releaseRefresh;
    const refreshHold = new Promise(resolve => { releaseRefresh = resolve; releases.push(resolve); });
    let refreshIntercepted;
    const refreshStarted = new Promise(resolve => { refreshIntercepted = resolve; });
    let interceptRefresh = false;
    const refreshPattern = `**/api/cms/collections/articles/records/${b.id}`;
    const refreshHandler = async route => {
      if (!interceptRefresh || route.request().method() !== 'GET') return route.continue();
      const response = await route.fetch();
      refreshIntercepted();
      await refreshHold;
      await route.fulfill({ response });
    };
    const publishPattern = '**/api/cms/publish';
    const publishHandler = route => route.fulfill({ json: { ok: true, data: { published: 0 } } });
    const deployPattern = '**/api/deploy';
    const deployHandler = route => route.fulfill({ json: { ok: true, data: { triggered: false, state: 'unconfigured', triggeredAt: new Date().toISOString(), message: 'Isolated async review; no deployment requested.' } } });
    await page.route(refreshPattern, refreshHandler); routes.push([refreshPattern, refreshHandler]);
    await page.route(publishPattern, publishHandler); routes.push([publishPattern, publishHandler]);
    await page.route(deployPattern, deployHandler); routes.push([deployPattern, deployHandler]);
    await page.getByRole('button', { name: 'Publish site', exact: true }).click();
    await page.getByRole('dialog', { name: 'Review publication', exact: true }).waitFor();
    interceptRefresh = true;
    await page.getByRole('dialog', { name: 'Review publication', exact: true }).getByRole('button', { name: /^(Publish \d+ items?|Rebuild site)$/ }).click();
    await refreshStarted;
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Typed during publication refresh');
    const refreshed = page.waitForResponse(response => response.url().endsWith(`/records/${b.id}`) && response.request().method() === 'GET');
    releaseRefresh();
    await refreshed;
    await page.waitForTimeout(100);
    await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === 'Unsaved changes'));
    check(await page.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === 'Typed during publication refresh', 'publication refresh preserves in-flight typing');
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('alertdialog').waitFor();
    check(await page.getByRole('alertdialog').count() === 1, 'publication refresh retains dirty guard');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Discard', exact: true }).click();
    await page.unroute(refreshPattern, refreshHandler);
    await page.unroute(publishPattern, publishHandler);
    await page.unroute(deployPattern, deployHandler);

    let releaseCreate;
    const createHold = new Promise(resolve => { releaseCreate = resolve; releases.push(resolve); });
    let createIntercepted;
    const createStarted = new Promise(resolve => { createIntercepted = resolve; });
    const createPattern = '**/api/cms/collections/articles/records';
    const createHandler = async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const response = await route.fetch();
      const body = await response.json();
      if (body.ok) createdIds.push(body.data.id);
      createIntercepted();
      await createHold;
      await route.fulfill({ response });
    };
    await page.route(createPattern, createHandler); routes.push([createPattern, createHandler]);
    await page.getByRole('button', { name: 'New Article', exact: true }).click();
    await createStarted;
    await page.getByRole('button', { name: /^Authors\s+\d+$/ }).click();
    await page.getByRole('grid', { name: 'Authors table', exact: true }).waitFor();
    releaseCreate();
    await page.waitForTimeout(500);
    check(await page.getByRole('grid', { name: 'Authors table', exact: true }).count() === 1, 'late article creation leaves Authors collection active');
    check(await page.getByRole('textbox', { name: 'Title', exact: true }).count() === 0, 'late create cannot install article draft in Authors editor');
    await page.screenshot({ path: 'output/playwright/cms-workflow-audit/race-create-navigation.png' });
    return results;
  } finally {
    for (const release of releases) release();
    for (const [pattern, handler] of routes) await page.unroute(pattern, handler);
    for (const id of createdIds) await page.request.delete(`${base}/${id}`, { headers });
  }
}
