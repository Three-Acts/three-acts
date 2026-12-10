// Final interface review UXF-05 / 06 / 11 / 14 / 16: keyboard and focus residue.
// - UXF-11: the table view's first Tab stops are "Skip to records" and "Skip to New Article".
// - UXF-06: focus never drops to <body> after entering or cancelling Select mode, after
//   Dismiss on a bulk refusal, on opening a redirect rule, or on Back from an untouched New record.
// - UXF-14: in Select mode an active search stays visible as a chip that clears it.
// - UXF-16: each refused item in the bulk banner opens that record.
// - UXF-05: a refused queue marks the Author picker inline (aria-invalid); Show field puts
//   the caret in the Body (not its toolbar) and repeated presses move to the next field.
// Two incomplete fixture articles are created through the API and deleted afterwards.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'keyboard-flows@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(`${message}\nafter:\n${results.join('\n')}`); results.push(`PASS ${message}`); };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const base = `${env.api}/api/cms/collections/articles/records`;
  const active = () => page.evaluate(() => {
    const el = document.activeElement;
    return { tag: el?.tagName, role: el?.getAttribute('role'), text: (el?.getAttribute('aria-label') || el?.textContent || '').trim().slice(0, 60), action: el?.getAttribute('data-toolbar-action'), recordId: el?.getAttribute('data-record-id'), heading: el?.hasAttribute('data-record-heading'), editable: el?.getAttribute('contenteditable') === 'true', body: el === document.body };
  });
  let headers;
  const ids = [];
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
    const stamp = Date.now();
    for (const letter of ['A', 'B']) {
      const created = (await (await page.request.post(base, { headers, data: { values: { title: `Keyboard flows ${letter} ${stamp}`, slug: `keyboard-flows-${letter.toLowerCase()}-${stamp}` } } })).json()).data;
      ids.push(created.id);
    }
    const [idA] = ids;

    // UXF-11: skip links are the first Tab stops.
    // Each from a fresh load, so Tab starts at the top of the document.
    const freshLoad = async () => {
      await page.reload();
      await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
      await page.waitForTimeout(300);
    };
    await freshLoad();
    await page.keyboard.press('Tab');
    check((await active()).text === 'Skip to records', `the first Tab stop is "Skip to records" (${(await active()).text})`);
    await page.keyboard.press('Enter');
    check((await active()).role === 'row', 'Skip to records puts focus on a records row');
    await freshLoad();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    check((await active()).text === 'Skip to New Article', 'the second is "Skip to New Article"');
    await page.keyboard.press('Enter');
    check((await active()).action === 'create', 'it puts focus on New Article');

    // UXF-14: search, then Select: the query stays visible and can be cleared.
    await page.getByRole('searchbox').first().fill(`Keyboard flows`);
    const select = page.locator('[data-toolbar-action="select"]');
    await select.focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const afterSelect = await active();
    check(afterSelect.role === 'row', `entering Select mode by keyboard focuses a row (${afterSelect.tag}[${afterSelect.role}])`);
    const chip = page.locator('[data-search-chip]');
    check(await chip.isVisible() && /Search: Keyboard flows/.test(await chip.innerText()), 'Select mode shows the active search as a chip');

    // UXF-16 / UXF-06: a refused bulk queue; Dismiss returns focus to Update items; a name opens the record.
    await page.locator(`[role="row"][data-record-id="${idA}"]`).click();
    const queueSelected = async () => {
      await page.getByRole('button', { name: 'Update items', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Queue to publish', exact: true }).click();
      await page.getByRole('alert').filter({ hasText: "Can't queue" }).waitFor();
    };
    await queueSelected();
    await page.getByRole('alert').filter({ hasText: "Can't queue" }).getByRole('button', { name: 'Dismiss', exact: true }).click();
    await page.waitForTimeout(200);
    check((await active()).text === 'Update items', 'Dismiss returns focus to Update items');
    await queueSelected();
    await page.getByRole('alert').filter({ hasText: "Can't queue" }).getByRole('button', { name: `“Keyboard flows A ${stamp}”` }).click();
    await page.waitForFunction(title => document.querySelector('[data-record-heading]')?.textContent?.trim() === title, `Keyboard flows A ${stamp}`);
    check(true, 'the refused item’s name opens that record');

    // UXF-05: refused queue marks Author; Show field → Body editable, then the next field.
    await page.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    const banner = page.getByRole('alert').filter({ hasText: /Can't queue to publish yet/ });
    await banner.waitFor();
    const authorInvalid = await page.evaluate(() => {
      const label = [...document.querySelectorAll('label')].find(item => item.textContent.replace('*', '').trim() === 'Author');
      const root = label?.closest('[data-field-root], div');
      const field = label?.parentElement;
      return { error: Boolean(field?.querySelector('[data-field-error]')), invalid: Boolean(field?.querySelector('[aria-invalid="true"]')) };
    });
    check(authorInvalid.error && authorInvalid.invalid, 'the Author picker shows the refusal inline and is marked invalid');
    const seen = [];
    let body = null;
    for (let press = 0; press < 6 && !body; press++) {
      await banner.getByRole('button', { name: 'Show field', exact: true }).click();
      await page.waitForTimeout(250);
      const now = await active();
      seen.push(now.editable ? 'Body(editable)' : `${now.tag}:${now.text.slice(0, 20)}`);
      if (now.editable) body = now;
    }
    check(Boolean(body), `Show field reaches the Body's editable text (${seen.join(' → ')})`);
    check(new Set(seen).size === seen.length, 'each press moves to the next field');
    await page.screenshot({ path: `${env.out}/${env.tag}-keyboard-show-field.png` });

    // UXF-06: Back from an untouched New record focuses a row.
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    if (await page.locator('[data-toolbar-action="cancel-selection"]').count()) {
      await page.locator('[data-toolbar-action="cancel-selection"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(200);
      check((await active()).action === 'select', 'Cancel in Select mode returns focus to Select');
    }
    await page.locator('[data-toolbar-action="create"]').click();
    await page.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    await page.waitForTimeout(400);
    const afterBack = await active();
    check(afterBack.role === 'row' && !afterBack.body, 'Back from an untouched New record focuses a row, not <body>');

    // UXF-06: opening a redirect rule focuses its heading.
    await page.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByRole('button', { name: 'Redirects', exact: true }).click();
    const firstRule = page.locator('[role="row"][data-record-id]').first();
    await firstRule.waitFor();
    await firstRule.click();
    await page.locator('[data-record-heading]').waitFor();
    await page.waitForTimeout(300);
    check((await active()).heading, 'opening a redirect rule focuses its heading');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    if (headers) {
      for (const id of ids) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
      // An untouched New record is removed by Back itself; double-check nothing titled "Untitled" was left by this run.
    }
    await ctx.close();
  }
}
