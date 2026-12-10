// Functional review F1 (P1), F12, F13 — settings screens publish like records.
// Page settings → a live page ("Licences"):
//   edit Meta title → the header says the live site is unchanged and offers Queue to publish →
//   Save keeps a draft (public route unchanged) → Queue to publish → queued.
//   Promotion: real `POST /api/cms/publish {collectionId:"page-settings"}` only when the
//   page-settings queue holds nothing but this page (then the public route must show the new
//   title, and the original is re-published); otherwise the promotion is not attempted (other
//   agents' queued pages are never promoted) and the script says so.
//   Restore: Move to draft → Revert to live version → original values, status published.
// Site settings: Save never queues (F12); ⌘S/Ctrl+S saves with focus outside the panel (F13);
// invalid JSON-LD blocks Save/Queue/⌘S with a visible reason and focuses the field (final review N6).
// The edited Twitter handle is restored and the status is left as found.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'settings-publish@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const notes = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const statusIs = label => page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout: 10000 });
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  // No deploy can ever be requested.
  await page.route('**/api/deploy', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'unavailable', message: 'Isolated audit' } }) }));
  const pagesBase = `${env.api}/api/cms/collections/page-settings/records`;
  const siteBase = `${env.api}/api/cms/collections/site-settings/records`;
  let headers;
  let pageOriginal = null;
  let siteOriginal = null;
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
    const pages = (await (await page.request.get(pagesBase, { headers })).json()).data.records;
    const target = pages.find(record => record.values.pageName === 'Licences' && record.publishStatus === 'published' && record.liveValues)
      ?? pages.find(record => record.publishStatus === 'published' && record.liveValues);
    pageOriginal = structuredClone(target);
    const publicPage = async () => (await (await page.request.get(`${env.api}/api/content/collections/page-settings/records`)).json()).data.records.find(record => record.id === target.id);

    // --- Page settings (F1)
    await page.getByRole('button', { name: 'Page', exact: true }).click();
    await page.getByRole('button', { name: new RegExp(`^${target.values.pageName}\\b`) }).first().click();
    const metaTitle = page.getByRole('textbox', { name: 'Meta title', exact: true });
    await metaTitle.waitFor();
    await page.getByText('Live site is up to date', { exact: true }).waitFor();
    check(await page.getByRole('button', { name: 'Queue to publish', exact: true }).count() === 0, 'a published, unchanged page offers no publish action');
    const newTitle = `${target.values.metaTitle} (r2 publish check)`;
    await metaTitle.fill(newTitle);
    await statusIs('Unsaved changes');
    check(await page.getByText('Draft changes — live site unchanged', { exact: true }).count() === 1, 'an edit says the live site is unchanged');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await statusIs('Saved');
    const drafted = (await (await page.request.get(`${pagesBase}/${target.id}`, { headers })).json()).data;
    check(drafted.publishStatus === 'draft' && drafted.values.metaTitle === newTitle, 'Save stores a draft (status draft, new title saved)');
    check((await publicPage())?.values.metaTitle === target.values.metaTitle, 'the public route still serves the live title');
    await page.screenshot({ path: `${env.out}/${env.tag}-settings-page-draft.png` });
    await page.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await page.getByText(/^Queued — /).waitFor();
    const queued = (await (await page.request.get(`${pagesBase}/${target.id}`, { headers })).json()).data;
    check(queued.publishStatus === 'queued_to_publish', 'Queue to publish queues the page (the missing path in F1)');
    await page.screenshot({ path: `${env.out}/${env.tag}-settings-page-queued.png` });

    const queue = (await (await page.request.get(pagesBase, { headers })).json()).data.records.filter(record => record.publishStatus === 'queued_to_publish');
    if (queue.length === 1 && queue[0].id === target.id) {
      const promoted = await (await page.request.post(`${env.api}/api/cms/publish`, { headers, data: { collectionId: 'page-settings' } })).json();
      check(promoted.ok, 'collection-scoped publish promoted the page');
      check((await publicPage())?.values.metaTitle === newTitle, 'the public route shows the new title after publishing');
      // Put the original back live: edit, queue, publish again (only this page is queued).
      await page.reload();
      await page.getByRole('button', { name: 'Page', exact: true }).click();
      await page.getByRole('button', { name: new RegExp(`^${target.values.pageName}\\b`) }).first().click();
      await metaTitle.fill(target.values.metaTitle);
      await page.getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await page.getByText(/^Queued — /).waitFor();
      await page.request.post(`${env.api}/api/cms/publish`, { headers, data: { collectionId: 'page-settings' } });
    } else {
      notes.push(`Promotion not attempted: the page-settings queue also holds ${queue.filter(record => record.id !== target.id).map(record => record.values.pageName).join(', ')} (another agent's state).`);
      // Restore: Move to draft, then Revert to live version.
      await page.getByRole('button', { name: 'More publish options', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Move to draft', exact: true }).click();
      await page.getByRole('button', { name: 'Revert to live version', exact: true }).waitFor();
      check((await (await page.request.get(`${pagesBase}/${target.id}`, { headers })).json()).data.publishStatus === 'draft', 'Move to draft takes it out of the queue');
      await page.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await page.getByText('Live site is up to date', { exact: true }).waitFor();
    }
    const restoredPage = (await (await page.request.get(`${pagesBase}/${target.id}`, { headers })).json()).data;
    check(restoredPage.publishStatus === 'published' && restoredPage.values.metaTitle === target.values.metaTitle, 'the page is back to its original values and status');
    pageOriginal = null;

    // --- Site settings: Save never queues (F12); ⌘S works with focus outside the panel (F13)
    const siteBefore = (await (await page.request.get(siteBase, { headers })).json()).data.records[0];
    siteOriginal = structuredClone(siteBefore);
    await page.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
    const handle = page.getByRole('textbox', { name: 'Twitter handle', exact: true });
    await handle.waitFor();
    await handle.fill(`${siteBefore.values.twitterHandle ?? ''}x`);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await statusIs('Saved');
    const siteSaved = (await (await page.request.get(`${siteBase}/${siteBefore.id}`, { headers })).json()).data;
    check(siteSaved.publishStatus !== 'queued_to_publish', `Site settings Save does not queue (status ${siteSaved.publishStatus})`);
    await handle.fill(siteBefore.values.twitterHandle ?? '');
    // Focus outside the panel: the guard dialog on CMS, then Cancel returns focus to the top bar.
    await page.getByRole('button', { name: 'CMS', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    const outside = await page.evaluate(() => !document.activeElement?.closest('section'));
    const saved = page.waitForResponse(response => response.url().includes('/collections/site-settings/records/') && response.request().method() === 'PUT');
    await page.keyboard.press('ControlOrMeta+s');
    await saved;
    await statusIs('Saved');
    check(outside, 'focus was outside the settings panel');
    const siteAfter = (await (await page.request.get(`${siteBase}/${siteBefore.id}`, { headers })).json()).data;
    check(siteAfter.values.twitterHandle === siteBefore.values.twitterHandle, '⌘S/Ctrl+S saved from outside the panel (handle restored)');
    check(siteAfter.publishStatus === siteBefore.publishStatus, `Site settings status left as found (${siteAfter.publishStatus})`);
    siteOriginal = null;

    // --- Final review N6: a blocked save says why and shows the field; never a silent no-op.
    const schema = page.getByRole('textbox', { name: 'Sitewide schema markup', exact: true });
    const schemaBefore = await schema.inputValue();
    let puts = 0;
    const countPuts = request => { if (request.method() === 'PUT' && request.url().includes('/collections/site-settings/records/')) puts++; };
    page.on('request', countPuts);
    await schema.fill('{ "@type": ');
    const reason = page.getByRole('button', { name: /Fix the structured data first/ });
    await reason.waitFor({ timeout: 5000 }).catch(() => {});
    check(await reason.isVisible(), 'the header says what blocks saving');
    const schemaFocused = () => schema.evaluate(el => el === document.activeElement);
    await handle.focus();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForTimeout(300);
    check(await schemaFocused(), 'Save with invalid JSON-LD moves focus to the structured data field');
    await handle.focus();
    await page.keyboard.press('ControlOrMeta+s');
    await page.waitForTimeout(300);
    check(await schemaFocused(), '⌘S/Ctrl+S with invalid JSON-LD does the same');
    const queueButton = page.getByRole('button', { name: 'Queue to publish', exact: true });
    if (await queueButton.count()) {
      await handle.focus();
      await queueButton.click();
      await page.waitForTimeout(300);
      check(await schemaFocused(), 'Queue to publish with invalid JSON-LD does the same');
    }
    check(puts === 0, 'no save request was sent while the JSON-LD is invalid');
    page.off('request', countPuts);
    await schema.fill(schemaBefore);
    await statusIs('Saved');
    await page.screenshot({ path: `${env.out}/${env.tag}-settings-site.png` });
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, notes };
  } finally {
    // Safety net: restore anything a failed step left changed.
    if (headers && pageOriginal) {
      const current = (await (await page.request.get(`${pagesBase}/${pageOriginal.id}`, { headers })).json()).data;
      if (current && current.values.metaTitle !== pageOriginal.values.metaTitle) {
        await page.request.put(`${pagesBase}/${pageOriginal.id}`, { headers, data: { expectedModifiedAt: current.modifiedAt, record: { ...current, publishStatus: 'draft', values: { ...current.values, metaTitle: pageOriginal.values.metaTitle } } } });
      }
    }
    if (headers && siteOriginal) {
      const current = (await (await page.request.get(`${siteBase}/${siteOriginal.id}`, { headers })).json()).data;
      if (current && current.values.twitterHandle !== siteOriginal.values.twitterHandle) {
        await page.request.put(`${siteBase}/${siteOriginal.id}`, { headers, data: { expectedModifiedAt: current.modifiedAt, record: { ...current, publishStatus: siteOriginal.publishStatus === 'queued_to_publish' ? 'queued_to_publish' : 'draft', values: { ...current.values, twitterHandle: siteOriginal.values.twitterHandle } } } });
      }
    }
    await ctx.close();
  }
}
