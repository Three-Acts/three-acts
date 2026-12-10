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
//
// The Publish button carries no queue count, so the count is read from the
// review's "Publish N items". Since the one-toast publish flow (1fac884) each
// run's progress and result is one toast, and a failed rebuild's tone-matched
// action is the toast's "Retry rebuild", which opens the "Retry site rebuild"
// review. "Nothing changed / nothing promoted" is proved with the API (fixture
// status and live snapshot), by counting publish requests, and by the count the
// reopened review shows.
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
  let publishRequests = 0;
  page.on('request', request => { if (request.method() === 'POST' && /\/api\/cms\/publish$/.test(new URL(request.url()).pathname)) publishRequests++; });
  // Toasts (env.toast explains why their parts are found with includeHidden).
  const toast = text => env.toast(page, text);
  const toastAction = (text, label) => env.toastButton(page, text, label);
  let headers;
  let fixture;
  const base = `${env.api}/api/cms/collections/${collectionId}/records`;
  const stored = async () => (await (await page.request.get(`${base}/${fixture.id}`, { headers })).json()).data;
  try {
    ({ headers } = await env.signIn(page, { email: env.email, password: env.password }));
    const publish = page.getByRole('button', { name: 'Publish site', exact: true });
    const review = page.getByRole('dialog', { name: 'Publish site', exact: true });
    const name = `Publication fixture ${Date.now()}`;
    const created = await (await page.request.post(base, { headers, data: { values: { name, slug: `publication-fixture-${Date.now()}`, description: 'Round-2 publication fixture.' } } })).json();
    if (!created.ok) throw new Error(JSON.stringify(created));
    fixture = created.data;
    const queued = await (await page.request.post(`${env.api}/api/cms/collections/${collectionId}/status`, { headers, data: { recordIds: [fixture.id], publishStatus: 'queued_to_publish' } })).json();
    if (!queued.ok) throw new Error(JSON.stringify(queued));
    await publish.click();
    // The review reads the saved queue as it opens; its confirm button carries the count.
    const confirmAny = review.getByRole('button', { name: /^Publish \d+ items?$/ });
    await confirmAny.waitFor();
    const queueLabel = await confirmAny.innerText();
    const initialCount = Number.parseInt(queueLabel.replace(/^Publish /, ''), 10);
    check(Number.isFinite(initialCount) && initialCount >= 1, `queue includes the fixture (${queueLabel})`);
    const confirm = review.getByRole('button', { name: queueLabel, exact: true });
    const groups = await review.getByRole('region').allTextContents();
    check(groups.some(text => text.includes(name)), 'review lists the queued fixture');
    await page.screenshot({ path: `${env.out}/${env.tag}-publish-review.png` });
    await review.getByRole('button', { name: 'Cancel', exact: true }).click();
    await review.waitFor({ state: 'hidden' });
    check(publishRequests === 0 && (await stored()).publishStatus === 'queued_to_publish', 'Cancel leaves the queue unchanged (no publish request; fixture still queued)');
    await publish.click();
    await confirmAny.waitFor();
    check(await confirmAny.innerText() === queueLabel, `reopened, the review shows the same queue (${queueLabel})`);
    const [response] = await Promise.all([page.waitForResponse('**/api/deploy'), confirm.click()]);
    // The run's one toast ends on the failure, with Retry rebuild as its action.
    const failedPublish = toast('Published, but the rebuild failed');
    await toastAction('Published, but the rebuild failed', 'Retry rebuild').waitFor();
    const promoted = await stored();
    check(publishRequests === 1 && promoted.publishStatus === 'published' && promoted.liveValues?.name === name, 'publish promoted the queued fixture before the rebuild failed');
    check(response.status() === 503, 'deploy request was stubbed (503), no real deployment');
    check(/Visitors still see the last good build/.test(await failedPublish.innerText()), 'the failure toast says the content is published and the site was not rebuilt');
    await page.screenshot({ path: `${env.out}/${env.tag}-publish-failure-retry.png` });
    // The UI's queue view follows the server: reopened, the review counts the promoted item out.
    const reviewCount = async () => {
      await publish.click();
      await review.waitFor();
      const label = await confirmAny.innerText({ timeout: 10000 }).catch(() => 'nothing queued');
      await review.getByRole('button', { name: 'Cancel', exact: true }).click();
      await review.waitFor({ state: 'hidden' });
      return label;
    };
    const itemsLabel = count => count === 0 ? 'nothing queued' : `Publish ${count} item${count === 1 ? '' : 's'}`;
    const afterPublish = await reviewCount();
    check(afterPublish === itemsLabel(initialCount - 1), `after the publish the review shows one item fewer (${afterPublish})`);

    // Requeue the fixture from its editor, then retry the rebuild: the retry must not promote it.
    const grid = await env.openCollection(page, 'Article categories');
    await grid.getByRole('gridcell', { name, exact: true }).click();
    await page.getByRole('textbox', { name: 'Description', exact: true }).fill('Round-2 publication fixture, edited.');
    await page.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await page.getByRole('main').getByText(/Queued — /).waitFor();
    let requeued = await stored();
    for (let attempt = 0; attempt < 40 && requeued.publishStatus !== 'queued_to_publish'; attempt++) { await page.waitForTimeout(250); requeued = await stored(); }
    check(requeued.publishStatus === 'queued_to_publish' && requeued.values.description === 'Round-2 publication fixture, edited.', 'the edited fixture is queued again');
    const afterRequeue = await reviewCount();
    check(afterRequeue === queueLabel, `requeued, the review counts it again (${afterRequeue})`);
    await toastAction('Published, but the rebuild failed', 'Retry rebuild').click();
    const retryReview = page.getByRole('dialog', { name: 'Retry site rebuild', exact: true });
    await retryReview.waitFor();
    const scope = await retryReview.innerText();
    check(scope.includes('Newly queued items and saved drafts will stay as they are'), 'retry dialog states its scope');
    const [retry] = await Promise.all([page.waitForResponse('**/api/deploy'), retryReview.getByRole('button', { name: 'Rebuild site', exact: true }).click()]);
    // A failed rebuild alone offers Try again.
    await toastAction('The rebuild failed', 'Try again').waitFor();
    check(publishRequests === 1, `retry rebuild did not promote the new queue (${publishRequests} publish request${publishRequests === 1 ? '' : 's'} in all)`);
    const stillQueued = await stored();
    check(stillQueued.publishStatus === 'queued_to_publish' && stillQueued.liveValues?.description === 'Round-2 publication fixture.', 'requeued edit stays queued; live snapshot unchanged');
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    check(errors.length === 0, `no application console errors${errors.length ? ': ' + errors.join('; ') : ''}`);
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, initialQueuedCount: initialCount, firstDeployResponse: response.status(), retryResponse: retry.status(), limitations: 'Deploy intercepted (503). Publish scoped to the fixture collection by request rewrite. No external deployment or live-site verification.' };
  } finally {
    if (fixture && headers) await page.request.delete(`${base}/${fixture.id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
