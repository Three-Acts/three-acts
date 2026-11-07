// Focused browser verification for the pointer/keyboard sortable multiple-reference control.
// Creates and removes one isolated API copy of the seeded Cedar House example.
async page => {
  const env = Object.assign({ cms: 'http://127.0.0.1:5204', api: 'http://localhost:5205', tag: 'studio-sortable' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/composer-integration';
  const fs = await import('node:fs/promises');
  await fs.mkdir(out, { recursive: true });
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = message => log.push(`PASS ${message}`);
  const fail = message => log.push(`FAIL ${message}`);
  const note = message => log.push(`NOTE ${message}`);
  const check = (condition, message) => condition ? pass(message) : fail(message);
  const collectionUrl = `${env.api}/api/cms/collections/case-studies/records`;
  const stamp = Date.now();
  const title = `QA Sortable Services ${stamp}`;
  const slug = `qa-sortable-services-${stamp}`;
  let headers, fixtureId;

  const api = async (method, url, data) => {
    const response = await p.request.fetch(url, { method, headers, data });
    let body = null;
    try { body = await response.json(); } catch { /* Preserve status for empty responses. */ }
    return { status: response.status(), ok: response.ok(), body };
  };
  const getRecord = async () => (await api('GET', `${collectionUrl}/${fixtureId}`)).body?.data;
  const readServices = record => JSON.parse(String(record.values.services));
  const waitSaved = async () => p.waitForFunction(
    () => [...document.querySelectorAll('[role="status"]')].some(element => element.textContent?.trim() === 'Saved'),
    null,
    { timeout: 12000 }
  );
  const waitOrder = async expected => {
    const wanted = expected.join(',');
    const started = Date.now();
    while (Date.now() - started < 12000) {
      const record = await getRecord();
      if (record && readServices(record).join(',') === wanted) return record;
      await p.waitForTimeout(150);
    }
    const actual = await getRecord();
    throw new Error(`Timed out waiting for Services order ${wanted}; got ${JSON.stringify(actual && readServices(actual))}`);
  };
  const openFixture = async () => {
    await p.getByRole('button', { name: /Case studies/ }).first().click();
    await p.getByRole('grid', { name: 'Case studies table' }).waitFor();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(title);
    await p.waitForTimeout(250);
    await p.getByRole('gridcell', { name: title, exact: true }).click();
    await p.getByRole('textbox', { name: 'Project title', exact: true }).waitFor();
  };
  const dragTo = async (from, to) => {
    const handle = p.getByRole('button', { name: `Reorder Services delivered item ${from + 1}`, exact: true });
    const destination = p.getByRole('group', { name: 'Services delivered', exact: true }).locator('[data-sort-row]').nth(to);
    await destination.scrollIntoViewIfNeeded();
    await handle.scrollIntoViewIfNeeded();
    const fromBox = await handle.boundingBox();
    const toBox = await destination.boundingBox();
    if (!fromBox || !toBox) throw new Error('Could not measure the Services drag handle or destination.');
    const x = fromBox.x + fromBox.width / 2;
    await p.mouse.move(x, fromBox.y + fromBox.height / 2);
    await p.mouse.down();
    await p.mouse.move(x, toBox.y + toBox.height / 2, { steps: 12 });
    await p.mouse.up();
  };
  const touchDragTo = async (from, to) => {
    const client = await p.context().newCDPSession(p);
    await client.send('Emulation.setTouchEmulationEnabled', { enabled: true, configuration: 'mobile' });
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const handle = p.getByRole('button', { name: `Reorder Services delivered item ${from + 1}`, exact: true });
    const destination = p.getByRole('group', { name: 'Services delivered', exact: true }).locator('[data-sort-row]').nth(to);
    await destination.scrollIntoViewIfNeeded();
    await handle.scrollIntoViewIfNeeded();
    const fromBox = await handle.boundingBox();
    const toBox = await destination.boundingBox();
    if (!fromBox || !toBox) throw new Error('Could not measure touch drag coordinates.');
    const x = fromBox.x + fromBox.width / 2;
    const startY = fromBox.y + fromBox.height / 2;
    const endY = toBox.y + toBox.height / 2;
    const before = await getRecord();
    note(`touch coordinates from=${from} ${JSON.stringify({ x, startY })} to=${to} ${JSON.stringify({ x, endY })} before=${JSON.stringify(readServices(before))}`);
    await p.evaluate(() => {
      window.__sortablePointerEvents = [];
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
        document.addEventListener(type, event => {
          const row = event.target instanceof Element ? event.target.closest('[data-sort-row]') : null;
          window.__sortablePointerEvents.push({ type, pointerType: event.pointerType, x: event.clientX, y: event.clientY, target: event.target instanceof Element ? event.target.getAttribute('aria-label') : null, row: row ? [...row.parentElement.children].indexOf(row) : null });
        }, true);
      }
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: startY, radiusX: 5, radiusY: 5, force: 1, id: 1 }] });
    for (let step = 1; step <= 12; step++) {
      const y = startY + (endY - startY) * step / 12;
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, radiusX: 5, radiusY: 5, force: 1, id: 1 }] });
      await p.waitForTimeout(25);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await client.detach();
    const pointerEvents = await p.evaluate(() => window.__sortablePointerEvents);
    note(`CDP touch input=${JSON.stringify({ count: pointerEvents.length, startTarget: pointerEvents[0]?.target, startRow: pointerEvents[0]?.row, endY: pointerEvents.at(-1)?.y })}`);
  };

  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const list = await api('GET', `${collectionUrl}?limit=500`);
    const seed = list.body?.data?.records?.find(record => record.values.title === 'A calmer booking journey for Cedar House');
    check(Boolean(seed), 'Cedar House case-study seed is available from the local API');
    if (!seed) return { results: log };

    const created = await api('POST', collectionUrl, { values: { ...seed.values, title, slug } });
    check(created.ok, `isolated case-study fixture created (${created.body?.error?.message ?? 'ok'})`);
    if (!created.ok) return { results: log };
    fixtureId = created.body.data.id;
    const seedOrder = JSON.parse(String(seed.values.services));
    note(`initial ordered service IDs=${JSON.stringify(seedOrder)}`);

    await openFixture();
    const serviceControls = p.getByRole('combobox', { name: 'Services delivered', exact: true });
    await serviceControls.first().getByText('Content strategy', { exact: true }).waitFor({ timeout: 8000 });
    const initialLabels = await serviceControls.allInnerTexts();
    check(initialLabels.length === 3 && /Content strategy/.test(initialLabels[0]) && /Website design and development/.test(initialLabels[1]) && /Brand film/.test(initialLabels[2]), 'editor labels match the initial service ID order');
    const handles = p.getByRole('button', { name: /^Reorder Services delivered item \d+$/ });
    check(await handles.count() === 3, 'three keyboard and pointer drag handles are available');
    check((await handles.first().getAttribute('aria-description') ?? '').includes('Home or End'), 'drag handles expose keyboard sorting instructions');
    const picker = p.getByRole('combobox', { name: 'Services delivered', exact: true }).first();
    await picker.click();
    await p.getByRole('listbox').waitFor();
    await p.getByRole('option').first().waitFor();
    const visibleOptions = await p.getByRole('option').allInnerTexts();
    note(`first picker visible options=${JSON.stringify(visibleOptions)}`);
    check(visibleOptions.some(value => /Content strategy/.test(value)) && !visibleOptions.some(value => /Website design and development|Brand film/.test(value)), 'visible reference choices omit services selected in sibling rows');
    await picker.press('Escape');
    await p.getByRole('listbox').waitFor({ state: 'detached' });

    // Mouse drag: last service to the first position.
    await dragTo(2, 0);
    await waitSaved();
    let current = await waitOrder(['service-film', 'service-strategy', 'service-development']);
    check(readServices(current).join(',') === 'service-film,service-strategy,service-development', 'mouse drag moves the last service to the first position and persists the order');
    const afterMouseLabels = await serviceControls.allInnerTexts();
    check(/Brand film/.test(afterMouseLabels[0]) && /Content strategy/.test(afterMouseLabels[1]) && /Website design and development/.test(afterMouseLabels[2]), 'mouse drag updates the displayed service order');

    // Keyboard Home, then End: move the last item to the top, then the first to the bottom.
    const lastHandle = p.getByRole('button', { name: 'Reorder Services delivered item 3', exact: true });
    await lastHandle.focus();
    await lastHandle.press('Home');
    await waitSaved();
    current = await waitOrder(['service-development', 'service-film', 'service-strategy']);
    check(readServices(current).join(',') === 'service-development,service-film,service-strategy', 'Home moves the focused service to the first position');
    await p.getByRole('status').filter({ hasText: 'Moved item 3 to position 1 of 3.' }).waitFor({ timeout: 3000 });
    pass('Home announces the moved item and final position');
    const firstHandle = p.getByRole('button', { name: 'Reorder Services delivered item 1', exact: true });
    await firstHandle.focus();
    await firstHandle.press('End');
    await waitSaved();
    current = await waitOrder(['service-film', 'service-strategy', 'service-development']);
    check(readServices(current).join(',') === 'service-film,service-strategy,service-development', 'End moves the focused service to the last position');
    await p.getByRole('status').filter({ hasText: 'Moved item 1 to position 3 of 3.' }).waitFor({ timeout: 3000 });
    pass('End announces the moved item and final position');

    // Touch drag uses real Chromium touch input so the component receives pointerType=touch.
    let touchSupported = true;
    try {
      await touchDragTo(2, 0);
    } catch (error) {
      touchSupported = false;
      note(`touch emulation could not be initialized in this browser: ${String(error.message || error).split('\n')[0]}`);
    }
    if (touchSupported) {
      await waitSaved();
      current = await waitOrder(['service-development', 'service-film', 'service-strategy']);
      check(readServices(current).join(',') === 'service-development,service-film,service-strategy', 'touch pointer drag moves the last service to the first position');
      const touchLabels = await serviceControls.allInnerTexts();
      check(/Website design and development/.test(touchLabels[0]), 'touch drag updates the visible order with Website design and development first');
    }

    // The X action removes a chosen row; subsequent add only offers unused targets.
    await p.getByRole('button', { name: 'Remove Services delivered item 2', exact: true }).click();
    await waitSaved();
    current = await waitOrder(['service-development', 'service-strategy']);
    check(readServices(current).join(',') === 'service-development,service-strategy', 'X removal deletes only the selected reference row');
    check(await serviceControls.count() === 2 && (await serviceControls.allInnerTexts()).every(value => !/Brand film/.test(value)), 'X removal clears only the selected row and keeps both other references');
    await p.getByRole('button', { name: 'Add services delivered', exact: true }).click();
    check(await serviceControls.count() === 3 && await p.getByRole('button', { name: 'Cancel', exact: true }).isVisible(), 'Add services delivered opens a picker without changing the saved rows');
    const addedPicker = p.getByRole('combobox', { name: 'Services delivered', exact: true }).last();
    await addedPicker.click();
    await p.getByRole('listbox').waitFor();
    await p.getByRole('option').first().waitFor();
    const addOptions = await p.getByRole('option').allInnerTexts();
    note(`new row visible options=${JSON.stringify(addOptions)}`);
    check(addOptions.some(value => /Brand film/.test(value)) && !addOptions.some(value => /Content strategy|Website design and development/.test(value)), 'adding a row makes only the unselected service available');
    await p.getByRole('option', { name: /^Brand film\s+Published$/ }).click();
    await waitSaved();
    current = await waitOrder(['service-development', 'service-strategy', 'service-film']);
    check(readServices(current).join(',') === 'service-development,service-strategy,service-film', 'the added service autosaves after the existing order');
    check(/Brand film/.test((await serviceControls.allInnerTexts())[2]), 'the added picker displays the selected named service');

    await p.reload();
    await p.getByRole('grid').first().waitFor();
    await openFixture();
    current = await waitOrder(['service-development', 'service-strategy', 'service-film']);
    check(readServices(current).join(',') === 'service-development,service-strategy,service-film' && await p.getByRole('combobox', { name: 'Services delivered', exact: true }).count() === 3, 'ordered Services and row count persist after reloading the editor');
    const reloadedLabels = await p.getByRole('combobox', { name: 'Services delivered', exact: true }).allInnerTexts();
    check(reloadedLabels.map(value => value.split('\n')[0]).join(',') === 'Website design and development,Content strategy,Brand film', 'named service labels match the saved order after reload');
    await p.screenshot({ path: `${out}/${env.tag}-references-reloaded.png` });
    return { results: log };
  } catch (error) {
    fail(`browser workflow threw: ${String(error.message || error).split('\n')[0]}`);
    await p.screenshot({ path: `${out}/${env.tag}-references-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    if (headers && fixtureId) {
      const removed = await p.request.delete(`${collectionUrl}/${fixtureId}`, { headers }).catch(() => null);
      const checkRemoval = async () => {
        const response = await api('GET', `${collectionUrl}/${fixtureId}`);
        check(Boolean(removed?.ok?.()) && response.status === 404, 'isolated case-study fixture is deleted after the browser workflow');
      };
      await checkRemoval().catch(error => fail(`fixture cleanup check failed: ${String(error.message || error).split('\n')[0]}`));
    }
    await ctx.close();
  }
}
