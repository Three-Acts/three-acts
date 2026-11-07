// Round-2 slice D: a refused status change is not a save failure.
// Repro from integration E2E: an article with every required field except
// "Published at" autosaves fine; "Queue to publish" is refused by the API.
// Expected: the save state keeps saying "Saved"; a separate, dismissible
// banner says "Can't queue to publish yet — Published at is required." with
// "Show field" (switches back to Write, scrolls to and focuses the control);
// the field shows the message inline until edited; nothing retries on its
// own; filling the field and queueing again succeeds.
// The fixture article is created through the API and deleted afterwards.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'status-validation@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const statusTexts = () => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(el => el.textContent));
  const statusIs = label => page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout: 10000 });
  const base = `${env.api}/api/cms/collections/articles/records`;
  const header = () => page.locator('header').filter({ has: page.getByRole('button', { name: 'Back to table', exact: true }) });
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  let headers;
  let fixtureId;
  const queueAttempts = [];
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
    const records = (await (await page.request.get(base, { headers })).json()).data.records;
    const template = records.find(record => record.publishStatus === 'published' && record.values.coverImage && record.values.author);
    const title = `Validation fixture ${Date.now()}`;
    const created = await (await page.request.post(base, { headers, data: { values: { ...template.values, title, slug: `validation-fixture-${Date.now()}`, publishedAt: '' } } })).json();
    if (!created.ok) throw new Error(JSON.stringify(created));
    fixtureId = created.data.id;
    page.on('request', request => {
      if (request.method() === 'PUT' && request.url().endsWith(`/records/${fixtureId}`) && (request.postData() || '').includes('"publishStatus":"queued_to_publish"')) queueAttempts.push(Date.now());
    });
    await page.reload();
    await page.getByRole('gridcell', { name: title, exact: true }).click();
    const excerpt = page.getByRole('textbox', { name: 'Excerpt', exact: true });
    await excerpt.waitFor();

    // Type, then queue straight away: the pending edit must be saved even though the queue is refused.
    await excerpt.click(); await excerpt.press('End'); await excerpt.pressSequentially(' Edited before queueing.', { delay: 20 });
    await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
    const alert = page.getByRole('alert').filter({ hasText: "Can't queue to publish yet" });
    await alert.waitFor();
    check((await alert.innerText()).includes("Can't queue to publish yet — Published at is required."), 'banner states what did not happen and why');
    await statusIs('Saved');
    const texts = await statusTexts();
    check(!texts.some(text => /Couldn.t save|not saved/i.test(text)), `save state keeps saying Saved (${texts.filter(Boolean).join(' | ')})`);
    check(!(await alert.innerText()).includes('retried'), 'banner does not promise an automatic retry');
    const server = (await (await page.request.get(`${base}/${fixtureId}`, { headers })).json()).data;
    check(server.values.excerpt.endsWith(' Edited before queueing.') && server.publishStatus !== 'queued_to_publish', 'the edit was saved; the record was not queued');
    const inline = page.locator('[data-field-error]');
    check(await inline.count() === 1 && (await inline.innerText()) === 'Published at is required.', 'the field shows the reason inline');
    const publishedAt = page.getByRole('textbox', { name: 'Published at', exact: true }).or(page.getByLabel('Published at', { exact: true }));
    check(await publishedAt.first().getAttribute('aria-invalid') === 'true', 'the control is marked invalid for assistive tech');
    await page.screenshot({ path: `${env.out}/${env.tag}-status-refused.png` });

    // Show field from the Preview tab: back to Write, scrolled into view, focused.
    await page.getByRole('tab', { name: 'Preview', exact: true }).click();
    await alert.getByRole('button', { name: 'Show field', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-field-error]')].some(error => error.parentElement.contains(document.activeElement)));
    check(await page.getByRole('tab', { name: 'Write', exact: true }).getAttribute('aria-selected') === 'true', 'Show field returns to the Write tab');
    const focused = await page.evaluate(() => {
      const el = document.activeElement;
      const rect = el.getBoundingClientRect();
      return { tag: el.tagName, type: el.getAttribute('type'), inView: rect.top >= 0 && rect.bottom <= innerHeight };
    });
    check(focused.inView && /INPUT|TEXTAREA/.test(focused.tag), `Show field focuses the Published at control (${focused.tag} ${focused.type}, in view)`);
    await page.screenshot({ path: `${env.out}/${env.tag}-status-show-field.png` });

    // Nothing retries the status change on its own.
    const attemptsSoFar = queueAttempts.length;
    await page.waitForTimeout(3000);
    check(queueAttempts.length === attemptsSoFar, `no automatic retry of the status change (${queueAttempts.length} queue attempt)`);

    // Dismiss clears the banner (and the inline marker); a new attempt brings both back.
    await alert.getByRole('button', { name: 'Dismiss', exact: true }).click();
    check(await page.getByRole('alert').filter({ hasText: "Can't queue to publish yet" }).count() === 0 && await page.locator('[data-field-error]').count() === 0, 'the banner can be dismissed');
    await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await alert.waitFor();
    check(await page.locator('[data-field-error]').count() === 1, 'a new refused attempt shows the banner and inline error again');

    // Fill the field: the inline error clears (banner stays); queueing again succeeds and clears the banner.
    await alert.getByRole('button', { name: 'Show field', exact: true }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('[data-field-error]')].some(error => error.parentElement.contains(document.activeElement)));
    await page.locator(':focus').fill('2026-11-06T10:00');
    await page.waitForFunction(() => !document.querySelector('[data-field-error]'));
    // UX-11: once every named field has changed, the banner goes too (no stale error).
    check(await alert.count() === 0, 'fixing the named field clears its inline error and the banner');
    await statusIs('Saved');
    await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await page.getByText('Queued — goes live at the next publish', { exact: true }).waitFor();
    check(await page.getByRole('alert').filter({ hasText: "Can't queue to publish yet" }).count() === 0, 'no refusal banner after a successful queue');
    const queued = (await (await page.request.get(`${base}/${fixtureId}`, { headers })).json()).data;
    check(queued.publishStatus === 'queued_to_publish' && Boolean(queued.values.publishedAt), 'filled field + Queue to publish queues the record');
    await page.screenshot({ path: `${env.out}/${env.tag}-status-queued.png` });

    // Functional review F3: a duplicate slug during autosave is a field error — not a retried failure — and clears when undone.
    const slugBox = page.getByRole('textbox', { name: 'Slug', exact: true });
    const ownSlug = await slugBox.inputValue();
    await slugBox.fill(template.values.slug);
    await statusIs('Not saved');
    const saveAlert = page.getByRole('alert').filter({ hasText: 'Not saved:' });
    await saveAlert.waitFor();
    const saveAlertText = await saveAlert.innerText();
    check(!/retried/i.test(saveAlertText) && await saveAlert.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'a duplicate slug promises no retry and offers no Retry');
    check(await page.locator('[data-field-error]').filter({ hasText: /unique|already/i }).count() === 1 && await slugBox.getAttribute('aria-invalid') === 'true', 'the slug field shows the error inline and is marked invalid');
    await page.screenshot({ path: `${env.out}/${env.tag}-status-duplicate-slug.png` });
    await slugBox.fill(ownSlug);
    await statusIs('Saved');
    await page.waitForTimeout(300);
    check(await page.getByRole('alert').filter({ hasText: 'Not saved:' }).count() === 0 && await page.locator('[data-field-error]').count() === 0, 'putting the saved slug back clears the stale error');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    if (fixtureId && headers) await page.request.delete(`${base}/${fixtureId}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
