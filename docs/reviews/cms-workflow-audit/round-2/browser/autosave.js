// Round-2 autosave verification (slice D) on the REST/file backend.
// Scenarios: coalesced debounced save + reload persists; typing mid-save;
// failure (route abort) → Couldn't save + Retry, no hammering; conflict via a
// concurrent API write → paused + Reload; navigating mid-debounce and
// mid-flight flushes instead of dropping; no write on open.
// Fixtures are created through the API and deleted afterwards.
// Configure with globalThis.CMS_AUDIT_ENV (see async-races.js).
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    tag: 'after',
    email: 'autosave-review@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  // Evidence screenshots go under env.out (CMS_AUDIT_OUT) only; without it none are written.
  const shot = name => (env.out ? page.screenshot({ path: `${env.out}/${env.tag}-${name}.png` }) : undefined);
  const statusIs = label => page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout: 10000 });
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const base = `${env.api}/api/cms/collections/articles/records`;
  const createdIds = [];
  const routes = [];
  const releases = [];
  let headers;
  // PUT bookkeeping per record id: count and maximum concurrency.
  // Journal delivery options in the query do not change which article was saved.
  const articlePath = id => `/api/cms/collections/articles/records/${id}`;
  const putId = request => request.method() === 'PUT' && new URL(request.url()).pathname.match(/^\/api\/cms\/collections\/articles\/records\/([^/]+)$/)?.[1];
  const puts = new Map();
  const track = id => { if (!puts.has(id)) puts.set(id, { count: 0, inFlight: 0, max: 0 }); return puts.get(id); };
  page.on('request', request => {
    const id = putId(request);
    if (!id) return;
    const entry = track(id);
    entry.count += 1; entry.inFlight += 1; entry.max = Math.max(entry.max, entry.inFlight);
  });
  const settle = request => { const id = putId(request); if (id) track(id).inFlight -= 1; };
  page.on('requestfinished', settle);
  page.on('requestfailed', settle);
  const server = async id => (await (await page.request.get(`${base}/${id}`, { headers })).json()).data;
  const excerpt = () => page.getByRole('textbox', { name: 'Excerpt', exact: true });
  const typeInto = async (locator, text) => { await locator.click(); await locator.press('End'); await locator.pressSequentially(text, { delay: 60 }); };
  // Save issues are persistent toasts in the Notifications region, not inline
  // banners (7f20f4d), announced through a role=alert copy.
  const toast = title => env.toast(page, { title });
  const toastButton = (title, name) => env.toastButton(page, { title }, name);
  try {
    ({ headers } = await env.signIn(page, { email: env.email, password: env.password }));
    await env.openCollection(page, 'Articles');
    const stamp = Date.now();
    const make = async suffix => {
      const body = await (await page.request.post(base, { headers, data: { values: { title: `Autosave ${suffix}`, slug: `autosave-${suffix.toLowerCase()}-${stamp}`, excerpt: `Fixture ${suffix}.`, body: 'Fixture body.' } } })).json();
      if (!body.ok) throw new Error(JSON.stringify(body));
      createdIds.push(body.data.id);
      return body.data;
    };
    const a = await make('A');
    const b = await make('B');
    await page.reload();

    // 1. Open → no write; burst of typing → one coalesced save; reload shows it.
    await page.getByRole('gridcell', { name: 'Autosave A', exact: true }).click();
    await excerpt().waitFor();
    check(await page.getByRole('button', { name: 'Save', exact: true }).count() === 0, 'publish-workflow record has no explicit Save button (autosave)');
    await page.waitForTimeout(1500);
    check(!puts.has(a.id), 'opening a record writes nothing');
    // The initial "Saved" can still be visible before the debounce fires.
    await Promise.all([
      page.waitForResponse(response => putId(response.request()) === a.id),
      typeInto(excerpt(), ' typed')
    ]);
    await statusIs('Saved');
    await page.waitForTimeout(1300);
    check(track(a.id).count === 1, `a burst of 6 keystrokes is one coalesced save (${track(a.id).count} PUT)`);
    check((await server(a.id)).values.excerpt === 'Fixture A. typed', 'debounced autosave persisted the latest text');
    await shot('autosave-saved');
    await page.reload();
    await page.getByRole('gridcell', { name: 'Autosave A', exact: true }).click();
    check(await excerpt().inputValue() === 'Fixture A. typed', 'reload shows the autosaved text');

    // 2. Typing while a save is in flight: kept, saved next, never concurrently.
    let release;
    let started;
    const startedPromise = new Promise(resolve => { started = resolve; });
    const hold = new Promise(resolve => { release = resolve; releases.push(resolve); });
    let holdNext = true;
    const holdPattern = url => url.pathname === articlePath(a.id);
    const holdHandler = async route => {
      if (route.request().method() !== 'PUT' || !holdNext) return route.continue();
      holdNext = false;
      const response = await route.fetch();
      started();
      await hold;
      await route.fulfill({ response }).catch(() => {});
    };
    await page.route(holdPattern, holdHandler); routes.push([holdPattern, holdHandler]);
    const before = track(a.id).count;
    await typeInto(excerpt(), ' one');
    await startedPromise;
    await statusIs('Saving…');
    await typeInto(excerpt(), ' two');
    await page.waitForTimeout(1300);
    check(track(a.id).count === before + 1, 'no second PUT while the first is in flight');
    release();
    await statusIs('Saved');
    await page.waitForTimeout(300);
    check(await excerpt().inputValue() === 'Fixture A. typed one two', 'mid-flight keystrokes survive the response merge');
    check((await server(a.id)).values.excerpt === 'Fixture A. typed one two', 'mid-flight keystrokes reach the server in the follow-up save');
    check(track(a.id).max === 1, 'never two concurrent PUTs for one record');
    await page.unroute(holdPattern, holdHandler);

    // 3. Failure: Couldn't save + Retry, edits kept, backoff instead of hammering.
    const failPattern = url => url.pathname === articlePath(a.id);
    const failHandler = route => (route.request().method() === 'PUT' ? route.abort('internetdisconnected') : route.continue());
    await page.route(failPattern, failHandler); routes.push([failPattern, failHandler]);
    const beforeFail = track(a.id).count;
    await typeInto(excerpt(), ' offline');
    await statusIs("Couldn't save");
    await toast("Couldn't save").waitFor();
    check(await page.getByRole('alert').filter({ hasText: "Couldn't save" }).count() > 0, 'failure is announced as an alert');
    check(await page.getByRole('button', { name: 'Retry', exact: true }).count() > 0 && await toastButton("Couldn't save", 'Retry').count() === 1, 'Retry is offered (beside the save state and on the failure toast)');
    const afterFirstFail = track(a.id).count;
    await typeInto(excerpt(), '!');
    await page.waitForTimeout(1200);
    check(track(a.id).count === afterFirstFail, `edits during the backoff do not hammer (${afterFirstFail - beforeFail} attempt so far)`);
    check(await excerpt().inputValue() === 'Fixture A. typed one two offline!', 'failed edits stay in the editor');
    await shot('autosave-failed');
    await page.unroute(failPattern, failHandler);
    await page.getByRole('button', { name: 'Retry', exact: true }).first().click();
    await statusIs('Saved');
    check((await server(a.id)).values.excerpt === 'Fixture A. typed one two offline!', 'Retry saves the kept edits');

    // 4. Conflict: concurrent API write → paused, reload resumes.
    const current = await server(a.id);
    const concurrent = await (await page.request.put(`${base}/${a.id}`, { headers, data: { expectedModifiedAt: current.modifiedAt, record: { ...current, values: { ...current.values, title: 'Autosave A (changed elsewhere)' } } } })).json();
    check(concurrent.ok, 'concurrent API write succeeds');
    await typeInto(excerpt(), ' stale');
    await statusIs('Not saved — changed elsewhere');
    const conflictToast = toast('Not saved — changed elsewhere');
    await conflictToast.waitFor();
    check(await toastButton('Not saved — changed elsewhere', 'Reload latest').count() === 1, 'conflict offers Reload latest');
    check((await conflictToast.innerText()).includes('Autosave is paused') && await page.getByRole('alert').filter({ hasText: 'Autosave is paused' }).count() === 1, 'conflict says autosave is paused');
    const afterConflict = track(a.id).count;
    await typeInto(excerpt(), ' more');
    await page.waitForTimeout(2000);
    check(track(a.id).count === afterConflict, 'no saves while paused by a conflict');
    await shot('autosave-conflict');
    await toastButton('Not saved — changed elsewhere', 'Reload latest').click();
    await page.getByRole('alertdialog', { name: 'Reload the latest version?', exact: true }).getByRole('button', { name: 'Reload latest', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some(el => el.value === 'Autosave A (changed elsewhere)'));
    check(await excerpt().inputValue() === 'Fixture A. typed one two offline!', 'reload replaces the stale draft with the server copy');
    await typeInto(excerpt(), ' resumed');
    await statusIs('Saved');
    const resumed = await server(a.id);
    check(resumed.values.excerpt === 'Fixture A. typed one two offline! resumed' && resumed.values.title === 'Autosave A (changed elsewhere)', 'autosave resumes after reload without clobbering the concurrent change');

    // 5a. Navigate to another record mid-debounce: flushed, no dialog.
    await typeInto(excerpt(), ' leaving');
    await page.getByRole('button', { name: 'Autosave B', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some(el => el.value === 'Autosave B'));
    check(await page.getByRole('alertdialog').count() === 0, 'switching records mid-debounce needs no discard dialog');
    check((await server(a.id)).values.excerpt === 'Fixture A. typed one two offline! resumed leaving', 'the pending edit was flushed before switching');

    // 5b. Back to table while a save is in flight: waits, then leaves; nothing dropped.
    let releaseBack;
    let startedBack;
    const startedBackPromise = new Promise(resolve => { startedBack = resolve; });
    const holdBack = new Promise(resolve => { releaseBack = resolve; releases.push(resolve); });
    const backPattern = url => url.pathname === articlePath(b.id);
    const backHandler = async route => {
      if (route.request().method() !== 'PUT') return route.continue();
      const response = await route.fetch();
      startedBack();
      await holdBack;
      await route.fulfill({ response }).catch(() => {});
    };
    await page.route(backPattern, backHandler); routes.push([backPattern, backHandler]);
    await typeInto(excerpt(), ' in flight');
    await startedBackPromise;
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.waitForTimeout(400);
    check(await excerpt().count() === 1, 'leaving waits for the in-flight save');
    releaseBack();
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    check((await server(b.id)).values.excerpt === 'Fixture B. in flight', 'in-flight edit landed before leaving');
    await page.unroute(backPattern, backHandler);

    // 5c. Switch collection mid-debounce: flushed.
    await page.getByRole('gridcell', { name: 'Autosave B', exact: true }).click();
    await typeInto(excerpt(), ' to authors');
    await env.openCollection(page, 'Authors');
    check(await page.getByRole('alertdialog').count() === 0, 'collection switch mid-debounce needs no dialog');
    check((await server(b.id)).values.excerpt === 'Fixture B. in flight to authors', 'collection switch flushed the pending edit');

    // 6. Failure + navigation: guard instead of silently dropping.
    await env.openCollection(page, 'Articles');
    await page.getByRole('gridcell', { name: 'Autosave B', exact: true }).click();
    const downPattern = url => url.pathname === articlePath(b.id);
    const downHandler = route => (route.request().method() === 'PUT' ? route.abort('failed') : route.continue());
    await page.route(downPattern, downHandler); routes.push([downPattern, downHandler]);
    await typeInto(excerpt(), ' unsaved');
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    const guard = page.getByRole('alertdialog', { name: 'Changes not saved', exact: true });
    await guard.waitFor();
    check((await guard.innerText()).includes('could not be saved'), 'leaving with an unsavable edit asks first');
    await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
    check(await excerpt().inputValue() === 'Fixture B. in flight to authors unsaved', 'cancel keeps the unsaved edit');
    await page.unroute(downPattern, downHandler);
    await page.getByRole('button', { name: 'Retry', exact: true }).first().click();
    await statusIs('Saved');
    check(track(b.id).max === 1 && track(a.id).max === 1, 'never concurrent PUTs across the whole run');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, puts: Object.fromEntries(puts) };
  } finally {
    for (const resolve of releases) resolve();
    for (const [pattern, handler] of routes) await page.unroute(pattern, handler).catch(() => {});
    for (const id of createdIds) if (headers) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
