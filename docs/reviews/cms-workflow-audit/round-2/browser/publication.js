// Round-1 publication script (../../browser/publication.js), parameterised for
// round 2. Same checks: the review lists the saved queue, Cancel changes
// nothing, Publish promotes queued content, a failed rebuild (deploy stubbed
// to 503 — no deployment can ever be triggered) offers Retry, and the retry
// rebuild never promotes items queued after the publish.
//
// Isolation changes (the r2 store is shared with other agents):
// - the queued item is a fixture Article category created here, not a seed;
// - the UI's publish request is rewritten to `{ collectionId: <fixture
//   collection> }`, so only the fixture's collection is promoted and other
//   agents' queued records keep their state; queue assertions are relative;
// - the fixture is deleted afterwards.
// Configure with globalThis.CMS_AUDIT_ENV (see async-races.js).
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'publishing.audit@example.com',
    password: 'local-audit'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const collectionId = 'article-categories';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const errors = [];
  page.on('console', message => { if (message.type() === 'error' && !/503|Failed to load resource/.test(message.text())) errors.push(message.text()); });
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  // Local fault injection: no request can trigger an external deployment.
  await page.route('**/api/deploy', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'unavailable', message: 'Isolated audit: rebuild unavailable' } }) }));
  // Scope the real promotion to the fixture's collection.
  await page.route('**/api/cms/publish', route => route.continue({ postData: JSON.stringify({ collectionId }) }));
  let headers;
  let fixture;
  const base = `${env.api}/api/cms/collections/${collectionId}/records`;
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
    const publish = page.getByRole('button', { name: /^Publish site/ });
    await publish.waitFor();
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    headers = { Authorization: `Bearer ${token}` };
    const name = `Publication fixture ${Date.now()}`;
    const created = await (await page.request.post(base, { headers, data: { values: { name, slug: `publication-fixture-${Date.now()}`, description: 'Round-2 publication fixture.' } } })).json();
    if (!created.ok) throw new Error(JSON.stringify(created));
    fixture = created.data;
    const queued = await (await page.request.post(`${env.api}/api/cms/collections/${collectionId}/status`, { headers, data: { recordIds: [fixture.id], publishStatus: 'queued_to_publish' } })).json();
    if (!queued.ok) throw new Error(JSON.stringify(queued));
    await page.reload();
    await publish.waitFor();
    // The shell renders before the asynchronous queue summary arrives.
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(button =>
      /^Publish site/.test(button.textContent || '') && Number.parseInt(button.getAttribute('aria-description') || '', 10) >= 1
    ));
    const queueBefore = await publish.getAttribute('aria-description');
    const initialCount = Number.parseInt(queueBefore, 10);
    check(Number.isFinite(initialCount) && initialCount >= 1, `queue includes the fixture (${queueBefore})`);
    await publish.click();
    const confirm = page.getByRole('button', { name: new RegExp(`^Publish ${initialCount} items?$`) });
    await confirm.waitFor();
    const groups = await page.getByRole('dialog').getByRole('region').allTextContents();
    check(groups.some(text => text.includes(name)), 'review lists the queued fixture');
    await page.screenshot({ path: `${env.out}/${env.tag}-publish-review.png` });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    check(await publish.getAttribute('aria-description') === queueBefore, 'Cancel leaves the queue unchanged');
    await publish.click();
    await confirm.waitFor();
    const [response] = await Promise.all([page.waitForResponse('**/api/deploy'), confirm.click()]);
    await page.getByRole('button', { name: 'Retry site rebuild', exact: true }).waitFor();
    const afterCount = initialCount - 1;
    await page.waitForFunction(expected => document.querySelector('button[aria-label^="Publish site"]')?.getAttribute('aria-description') === expected, `${afterCount} queued item${afterCount === 1 ? '' : 's'}`);
    const promoted = (await (await page.request.get(`${base}/${fixture.id}`, { headers })).json()).data;
    check(promoted.publishStatus === 'published' && promoted.liveValues?.name === name, 'publish promoted the queued fixture before the rebuild failed');
    check(response.status() === 503, 'deploy request was stubbed (503), no real deployment');
    await page.screenshot({ path: `${env.out}/${env.tag}-publish-failure-retry.png` });

    // Requeue the fixture from its editor, then retry the rebuild: the retry must not promote it.
    await page.getByRole('button', { name: /^Article categories\s+\d+$/ }).click();
    await page.getByRole('gridcell', { name, exact: true }).click();
    await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Round-2 publication fixture, edited.');
    await page.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await page.waitForFunction(expected => document.querySelector('button[aria-label^="Publish site"]')?.getAttribute('aria-description') === expected, `${initialCount} queued item${initialCount === 1 ? '' : 's'}`);
    await page.getByRole('button', { name: 'Retry site rebuild', exact: true }).click();
    const scope = await page.getByRole('dialog').innerText();
    check(scope.includes('Newly queued items and saved drafts will stay as they are'), 'retry dialog states its scope');
    const [retry] = await Promise.all([page.waitForResponse('**/api/deploy'), page.getByRole('button', { name: 'Rebuild site', exact: true }).click()]);
    await page.getByRole('button', { name: 'Retry site rebuild', exact: true }).waitFor();
    const remaining = await publish.getAttribute('aria-description');
    check(remaining === `${initialCount} queued item${initialCount === 1 ? '' : 's'}`, `retry rebuild did not promote the new queue (${remaining})`);
    const stillQueued = (await (await page.request.get(`${base}/${fixture.id}`, { headers })).json()).data;
    check(stillQueued.publishStatus === 'queued_to_publish' && stillQueued.liveValues?.description === 'Round-2 publication fixture.', 'requeued edit stays queued; live snapshot unchanged');
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    check(errors.length === 0, `no application console errors${errors.length ? ': ' + errors.join('; ') : ''}`);
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, initialQueuedCount: initialCount, firstDeployResponse: response.status(), retryResponse: retry.status(), limitations: 'Deploy intercepted (503). Publish scoped to the fixture collection by request rewrite. No external deployment or live-site verification.' };
  } finally {
    if (fixture && headers) await page.request.delete(`${base}/${fixture.id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
