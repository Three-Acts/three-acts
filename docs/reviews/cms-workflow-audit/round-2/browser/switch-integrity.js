// Round-2 slice D, code-review F1/F2: session switches never drop work.
// 1. Duplicate with an edit still inside the autosave debounce, clicked
//    without moving focus (dispatchEvent — what Safari does for buttons): the
//    original keeps its edit, the copy is made from it, nothing is lost.
// 2. Navigating to another record while an upload is in progress waits for
//    the upload, saves it with the record, then leaves.
// 3. (Final review N1) Duplicate on a discount code (explicit save) with
//    unsaved edits asks first, like Back: Cancel keeps the edits on the
//    original; Discard duplicates the saved version. Nothing is dropped silently.
// Fixtures are created through the API and deleted afterwards. Uses a local
// PNG from the evidence folder as the upload.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'switch-integrity@example.test',
    password: 'audit-local',
    image: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition/after-editor-390.png'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const base = `${env.api}/api/cms/collections/articles/records`;
  const createdIds = [];
  const discountIds = [];
  let discountsBefore = null;
  let headers;
  let releaseUpload;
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
    const make = async suffix => {
      const body = await (await page.request.post(base, { headers, data: { values: { title: `Switch ${suffix} ${stamp}`, slug: `switch-${suffix.toLowerCase()}-${stamp}`, excerpt: `Fixture ${suffix}.`, body: 'Fixture body.' } } })).json();
      if (!body.ok) throw new Error(JSON.stringify(body));
      createdIds.push(body.data.id);
      return body.data;
    };
    const a = await make('A');
    const b = await make('B');
    const server = async id => (await (await page.request.get(`${base}/${id}`, { headers })).json()).data;
    await page.reload();

    // 1. Duplicate inside the debounce, clicked without moving focus.
    await page.getByRole('gridcell', { name: a.values.title, exact: true }).click();
    const excerpt = page.getByRole('textbox', { name: 'Excerpt', exact: true });
    await excerpt.click(); await excerpt.press('End'); await excerpt.pressSequentially(' edited', { delay: 20 });
    const listCountBefore = (await (await page.request.get(base, { headers })).json()).data.records.length;
    await page.getByRole('button', { name: 'Duplicate', exact: true }).dispatchEvent('click');
    await page.waitForFunction(title => [...document.querySelectorAll('input')].some(el => el.value === `${title} (copy)`), a.values.title);
    const all = (await (await page.request.get(base, { headers })).json()).data.records;
    const copy = all.find(record => record.values.title === `${a.values.title} (copy)`);
    if (copy) createdIds.push(copy.id);
    check(all.length === listCountBefore + 1 && Boolean(copy), 'Duplicate created one copy');
    check((await server(a.id)).values.excerpt === 'Fixture A. edited', 'the original kept the edit that was still inside the debounce');
    check(copy.values.excerpt === 'Fixture A. edited', 'the copy was made from the saved original');
    await page.screenshot({ path: `${env.out}/${env.tag}-switch-duplicate.png` });

    // 2. Navigate mid-upload: waits for the upload, saves it, then leaves.
    await page.getByRole('button', { name: 'Back to table', exact: true }).click();
    await page.getByRole('gridcell', { name: a.values.title, exact: true }).click();
    await excerpt.waitFor();
    const uploadPattern = '**/api/cms/collections/articles/assets/**';
    let uploadStarted;
    const started = new Promise(resolve => { uploadStarted = resolve; });
    const hold = new Promise(resolve => { releaseUpload = resolve; });
    await page.route(uploadPattern, async route => {
      try {
        const response = await route.fetch();
        uploadStarted();
        await hold;
        await route.fulfill({ response });
      } catch {
        // released by cleanup
      }
    });
    await page.locator(`input[type="file"][id^="${a.id}-coverImage"]`).first().setInputFiles(env.image);
    await started;
    await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === 'Uploading…'));
    await page.getByRole('button', { name: b.values.title, exact: true }).click();
    await page.waitForTimeout(500);
    check(await page.getByRole('region', { name: `${a.values.title} editor`, exact: true }).count() === 1 && await page.getByRole('alertdialog').count() === 0, 'leaving waits while the upload is in progress (no silent discard, no dialog)');
    releaseUpload();
    await page.waitForFunction(title => [...document.querySelectorAll('input')].some(el => el.value === title), b.values.title);
    const cover = String((await server(a.id)).values.coverImage || '');
    check(/after-editor-390/.test(cover) || /"src":"[^"]+"/.test(cover), `the finished upload was saved with the record before leaving (${cover.slice(0, 80)}…)`);
    await page.screenshot({ path: `${env.out}/${env.tag}-switch-upload.png` });
    await page.unroute(uploadPattern);

    // --- 3. Explicit-save Duplicate (N1)
    const codes = `${env.api}/api/cms/collections/discount-codes/records`;
    const codesBefore = new Set((await (await page.request.get(codes, { headers })).json()).data.records.map(record => record.id));
    discountsBefore = codesBefore;
    const fixture = (await (await page.request.post(codes, { headers, data: { values: { code: `SWITCH${Date.now()}`, discountType: 'percentage', amount: 10 } } })).json()).data;
    discountIds.push(fixture.id);
    await page.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
    await page.getByRole('gridcell', { name: fixture.values.code, exact: true }).click();
    const codeBox = page.getByRole('textbox', { name: 'Code', exact: true });
    await codeBox.waitFor();
    await codeBox.fill(`${fixture.values.code}X`);
    await page.getByRole('spinbutton', { name: 'Amount', exact: true }).or(page.getByRole('textbox', { name: 'Amount', exact: true })).first().fill('25');
    await page.getByRole('status').filter({ hasText: 'Unsaved changes' }).waitFor();
    await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
    const ask = page.getByRole('alertdialog');
    await ask.waitFor({ timeout: 5000 }).catch(() => {});
    check(await ask.isVisible() && /unsaved changes/i.test(await ask.innerText()), 'Duplicate on a dirty discount code asks before leaving it');
    await ask.getByRole('button', { name: 'Cancel', exact: true }).click();
    await ask.waitFor({ state: 'detached' });
    const codesNow = async () => (await (await page.request.get(codes, { headers })).json()).data.records;
    check(await codeBox.inputValue() === `${fixture.values.code}X` && (await codesNow()).filter(record => !codesBefore.has(record.id)).length === 1, 'Cancel keeps the typed code on the original and makes no copy');
    await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
    await ask.getByRole('button', { name: 'Discard', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-record-heading]')?.textContent?.trim() === 'Untitled');
    const after = await codesNow();
    for (const record of after) if (!codesBefore.has(record.id) && !discountIds.includes(record.id)) discountIds.push(record.id);
    const codeCopy = after.find(record => !codesBefore.has(record.id) && record.id !== fixture.id);
    const original = after.find(record => record.id === fixture.id);
    check(codeCopy && codeCopy.values.amount === 10 && !codeCopy.values.code, `Discard duplicates the saved version (copy amount ${codeCopy?.values.amount}, code blank)`);
    check(original.values.code === fixture.values.code && original.values.amount === 10, 'the original keeps its saved values');
    await page.screenshot({ path: `${env.out}/${env.tag}-switch-explicit-duplicate.png` });
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    if (releaseUpload) releaseUpload();
    for (const id of createdIds) if (headers) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    // Every discount code this run made (the fixture, and any copy — even one a failing run never saw).
    const codesUrl = `${env.api}/api/cms/collections/discount-codes/records`;
    if (headers && discountsBefore) {
      const now = (await (await page.request.get(codesUrl, { headers }).catch(() => null))?.json().catch(() => null))?.data?.records ?? [];
      for (const record of now) if (!discountsBefore.has(record.id) && !discountIds.includes(record.id)) discountIds.push(record.id);
    }
    for (const id of discountIds) if (headers) await page.request.delete(`${codesUrl}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
