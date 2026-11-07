// Interface review UX-01/UX-02 keyboard paths (slice D), REST/file backend.
// - Collection actions are ordinary Tab stops, Search first.
// - New Article → focus in Title; typing a title fills the slug (UX-04).
// - Back to table → that record's row is focused; Enter on a row → the editor heading is focused.
// - "Skip to editor" is the first Tab stop with a record open.
// - Status actions (refused and successful) keep focus in the editor, on the replacement control.
// - Delete (confirm) → focus on the neighbouring row, never <body>.
// Fixtures: one article created with New (deleted through the UI), one complete article via the API (deleted after).
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'focus-review@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const active = () => page.evaluate(() => {
    const el = document.activeElement;
    const labelFor = el?.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent?.replace('*', '').trim() : null;
    return { tag: el?.tagName, name: el?.getAttribute('aria-label') || el?.textContent?.trim().slice(0, 40) || '', label: labelFor, recordId: el?.getAttribute('data-record-id'), heading: el?.hasAttribute('data-record-heading') ?? false, isBody: el === document.body, value: el?.value };
  });
  const statusIs = label => page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout: 10000 });
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const base = `${env.api}/api/cms/collections/articles/records`;
  let headers;
  const createdIds = [];
  try {
    await page.goto(`${env.cms}/`);
    await Promise.race([
      page.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
      page.getByRole('button', { name: /^Publish site/ }).waitFor().catch(() => {})
    ]);
    if (await page.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await page.getByRole('textbox', { name: 'Email', exact: true }).fill(env.email);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(env.password);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    headers = { Authorization: `Bearer ${token}` };

    // UX-02: Search, then each action, as ordinary Tab stops.
    await page.getByRole('searchbox').or(page.getByPlaceholder('Search articles…')).first().focus();
    const order = [];
    for (let index = 0; index < 4; index++) {
      await page.keyboard.press('Tab');
      order.push((await active()).name);
    }
    check(JSON.stringify(order) === JSON.stringify(['Select', 'Export view', 'Import', 'New Article']), `collection actions are Tab stops after Search (${order.join(' → ')})`);

    // UX-01: New Article → Title focused; UX-04: the slug follows the title.
    await page.keyboard.press('Enter');
    const titleBox = page.getByRole('textbox', { name: 'Title', exact: true });
    await titleBox.waitFor();
    await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT');
    check(await titleBox.evaluate(el => el === document.activeElement), 'New Article puts focus in Title');
    const title = `Focus fixture ${Date.now()}`;
    await page.keyboard.type(title, { delay: 5 });
    const slug = await page.getByRole('textbox', { name: 'Slug', exact: true }).inputValue();
    check(slug === title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), `the slug is generated from the title (${slug})`);
    check(await page.getByText('Generated from the title — edit to override.', { exact: true }).count() === 1, 'the slug says it is generated');
    await statusIs('Saved');
    const newId = await page.evaluate(() => document.querySelector('code.break-all')?.textContent ?? null);
    if (newId) createdIds.push(newId);

    // Back to table → the record's row is focused.
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-record-id'));
    check((await active()).recordId === newId, 'Back to table focuses the row of the record just left');

    // Enter on the focused row → the editor heading is focused.
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-record-heading'));
    check((await active()).heading, 'opening a record from the table focuses its heading');

    // Skip to editor: first Tab stop with a record open.
    // It precedes the top bar: Shift+Tab from the first top-bar control reaches it, and it is visible when focused.
    await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button').first().focus();
    await page.keyboard.press('Shift+Tab');
    const skip = await active();
    const skipBox = await page.getByRole('link', { name: 'Skip to editor', exact: true }).boundingBox();
    check(skip.name === 'Skip to editor' && Boolean(skipBox && skipBox.width > 20 && skipBox.height > 10), 'Skip to editor is the first Tab stop and visible on focus');
    await page.keyboard.press('Enter');
    check((await active()).heading, 'Skip to editor moves focus to the editor heading');

    // A refused queue keeps focus on the control (not <body>).
    await page.getByRole('button', { name: 'Queue to publish', exact: true }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('alert').filter({ hasText: "Can't queue to publish yet" }).waitFor();
    await page.waitForTimeout(200);
    const afterRefusal = await active();
    check(!afterRefusal.isBody, `a refused queue keeps focus in the editor (${afterRefusal.name})`);

    // Delete (confirm) → the neighbouring row is focused.
    await page.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-record-id'), null, { timeout: 5000 }).catch(() => {});
    const afterDelete = await active();
    check(!afterDelete.isBody && Boolean(afterDelete.recordId) && afterDelete.recordId !== newId, 'after Delete, focus is on a neighbouring row');
    if (newId) createdIds.splice(createdIds.indexOf(newId), 1);

    // A successful queue → focus on the replacement control; Move to draft → back on Queue.
    const template = (await (await page.request.get(base, { headers })).json()).data.records.find(record => record.publishStatus === 'published' && record.values.coverImage);
    const fixtureTitle = `Focus queue ${Date.now()}`;
    const created = await (await page.request.post(base, { headers, data: { values: { ...template.values, title: fixtureTitle, slug: `focus-queue-${Date.now()}` } } })).json();
    createdIds.push(created.data.id);
    await page.reload();
    await page.getByRole('gridcell', { name: fixtureTitle, exact: true }).click();
    const queue = page.locator('header').getByRole('button', { name: 'Queue to publish', exact: true });
    await queue.focus();
    await page.keyboard.press('Enter');
    await page.getByText('Queued — goes live at the next publish', { exact: true }).waitFor();
    await page.waitForTimeout(150);
    const afterQueue = await active();
    check(afterQueue.name === 'More publish options', `after queueing, focus moves to the replacement control (${afterQueue.name})`);
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Move to draft', exact: true }).waitFor();
    await page.keyboard.press('Enter');
    await queue.waitFor();
    await page.waitForTimeout(150);
    const afterDraft = await active();
    check(afterDraft.name === 'Queue to publish', `after Move to draft, focus is on Queue to publish (${afterDraft.name})`);
    await page.screenshot({ path: `${env.out}/${env.tag}-focus.png` });
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    for (const id of createdIds) if (headers) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
