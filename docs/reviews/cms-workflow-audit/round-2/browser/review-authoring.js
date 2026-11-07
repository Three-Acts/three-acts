// Independent functional review (round 2), area 1: authoring & recovery.
// REST/file backend. Every fixture is prefixed "QA review" and deleted at the end.
// Observations are recorded (not thrown) so one defect does not hide the rest;
// `fail` entries are the defects. No publish or deploy request is made.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'review' }, page.cmsAuditEnv || {}, { tag: 'review' });
  const out = '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`);
  const fail = m => log.push(`FAIL ${m}`);
  const note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const stamp = Date.now();
  const articles = `${env.api}/api/cms/collections/articles/records`;
  const created = []; // [collectionId, id]
  const writes = [];
  p.on('request', r => { if (r.url().includes('/api/cms/') && !['GET', 'OPTIONS'].includes(r.method())) writes.push({ t: Date.now(), m: r.method(), u: r.url(), body: r.postData() || '' }); });
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
  const statusTexts = () => p.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(el => el.textContent.trim()).filter(Boolean));
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (col, id) => (await api('GET', `${env.api}/api/cms/collections/${col}/records/${id}`)).data;
  const header = () => p.locator('header').filter({ has: p.getByRole('button', { name: 'Back to table', exact: true }) });
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-authoring-error-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); } };
  try {
    await p.goto(env.cms);
    await Promise.race([
      p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
      p.getByRole('button', { name: 'Publish site', exact: true }).waitFor().catch(() => {})
    ]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-review@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid', { name: 'Articles table' }).waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const seed = (await api('GET', `${articles}?limit=500`)).data.records;
    const takenSlug = seed.find(r => r.publishStatus === 'published').values.slug;
    const title = `QA review authoring ${stamp}`;
    const slug = `qa-review-authoring-${stamp}`;
    let id;

    // 1. Create through the UI; rich body via toolbar + shortcuts.
    await step('create', async () => {
      const [resp] = await Promise.all([
        p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
        p.getByRole('button', { name: 'New Article', exact: true }).click()
      ]);
      id = (await resp.json()).data.id;
      created.push(['articles', id]);
      check(Boolean(id), `New Article creates a record immediately (POST, id ${id})`);
      await p.getByRole('textbox', { name: 'Title', exact: true }).fill(title);
      await p.getByRole('textbox', { name: 'Slug', exact: true }).fill(slug);
      await p.getByRole('textbox', { name: 'Excerpt', exact: true }).fill('QA review excerpt.');
      const body = p.getByRole('textbox', { name: 'Body', exact: true });
      await body.click();
      await p.keyboard.type('Opening line with ');
      await p.keyboard.press('ControlOrMeta+b'); await p.keyboard.type('bold'); await p.keyboard.press('ControlOrMeta+b');
      await p.keyboard.type(', ');
      await p.keyboard.press('ControlOrMeta+i'); await p.keyboard.type('italic'); await p.keyboard.press('ControlOrMeta+i');
      await p.keyboard.type(' and ');
      await p.keyboard.press('ControlOrMeta+e'); await p.keyboard.type('code'); await p.keyboard.press('ControlOrMeta+e');
      await p.keyboard.type(' in queued_to_publish.');
      await p.keyboard.press('Enter');
      await p.getByRole('toolbar', { name: 'Formatting' }).getByRole('button', { name: 'Heading 3', exact: true }).click();
      await p.keyboard.type('Toolbar heading three');
      await p.keyboard.press('Enter');
      await p.getByRole('toolbar', { name: 'Formatting' }).getByRole('button', { name: 'Numbered list', exact: true }).click();
      await p.keyboard.type('step one'); await p.keyboard.press('Enter'); await p.keyboard.type('step two');
      await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
      await p.getByRole('toolbar', { name: 'Formatting' }).getByRole('button', { name: 'Quote', exact: true }).click();
      await p.keyboard.type('Quoted via toolbar');
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = await rec('articles', id);
      const md = String(stored.values.body);
      note(`stored body: ${JSON.stringify(md)}`);
      check(md.includes('**bold**') && md.includes('*italic*') && md.includes('`code`'), 'shortcuts (Cmd/Ctrl+B/I/E) store **bold**, *italic*, `code`');
      check(md.includes('queued_to_publish'), 'underscores stay literal');
      check(/^### Toolbar heading three$/m.test(md), 'toolbar Heading 3 stores ###');
      check(/^1\. step one\n2\. step two$/m.test(md), 'toolbar numbered list stores 1./2.');
      check(/^> Quoted via toolbar$/m.test(md), 'toolbar Quote stores >');
      check(stored.values.title === title && stored.values.slug === slug, 'title/slug autosaved without pressing Save');
      check(stored.publishStatus === 'not_published', `new record is not on the site (${stored.publishStatus})`);
      await p.screenshot({ path: `${out}/${env.tag}-authoring-created.png` });
    });

    // 2. Paste is reduced to the supported subset; pasted image refused visibly.
    await step('paste', async () => {
      const body = p.getByRole('textbox', { name: 'Body', exact: true });
      await body.click();
      await p.keyboard.press('ControlOrMeta+End');
      await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
      const html = '<h1>Pasted H1</h1><p><span style="color:red;font-size:40px">Red text</span> <u>under</u> <a href="javascript:alert(1)">bad link</a> <a href="https://example.com/ok">good link</a></p><table><tr><td>cell</td></tr></table><script>alert(1)</script>';
      await body.evaluate((el, html) => {
        const dt = new DataTransfer();
        dt.setData('text/html', html);
        dt.setData('text/plain', 'Pasted H1 Red text under bad link good link cell');
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      }, html);
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const md = String((await rec('articles', id)).values.body);
      note(`body after HTML paste: ${JSON.stringify(md.slice(md.indexOf('Quoted')))}`);
      check(!/javascript:/i.test(md) && !/<script|<table|<span|style=/i.test(md), 'paste drops javascript: links, script, table and inline styles');
      check(md.includes('[good link](https://example.com/ok)'), 'paste keeps a safe link');
      check(!/^# /m.test(md), 'pasted H1 is reduced to a supported heading/paragraph (no # level 1)');
      const before = String((await rec('articles', id)).values.body);
      await body.evaluate(el => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array([137, 80, 78, 71])], 'pasted.png', { type: 'image/png' }));
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await p.waitForTimeout(800);
      const msg = await p.locator('[role="alert"], [role="status"]').filter({ hasText: /image/i }).allTextContents();
      check(msg.length > 0, `pasted image refused with a visible message (${msg.join(' | ')})`);
      await p.waitForTimeout(1500);
      check(String((await rec('articles', id)).values.body) === before, 'pasted image did not change the stored body');
    });

    // 3. Reload persistence + rich text re-render.
    await step('reload', async () => {
      await p.reload();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await p.locator('[contenteditable="true"] h3').first().waitFor();
      const ed = p.locator('[contenteditable="true"]').first();
      check(await ed.locator('strong').count() >= 1 && await ed.locator('em').count() >= 1 && await ed.locator('code').count() >= 1 && await ed.locator('ol li').count() === 2 && await ed.locator('blockquote').count() >= 1, 'reload + reopen renders bold/italic/code/H3/numbered list/quote');
      check(await p.getByRole('textbox', { name: 'Excerpt', exact: true }).inputValue() === 'QA review excerpt.', 'excerpt persisted across reload');
      // Opening must not write.
      const n = writes.length; await p.waitForTimeout(2000);
      check(writes.length === n, 'reopening the formatted record writes nothing (never dirty on open)');
    });

    // 4. Keyboard save: Cmd/Ctrl+S saves before the 1 s debounce.
    await step('keyboard-save', async () => {
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' K');
      const t0 = Date.now(); const n = writes.length;
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForFunction(() => true);
      await p.waitForTimeout(400);
      const early = writes.slice(n).find(w => w.m === 'PUT');
      check(Boolean(early) && early.t - t0 < 400, `Cmd/Ctrl+S saves immediately (PUT after ${early ? early.t - t0 : 'none'} ms)`);
      await statusIs('Saved');
      check((await rec('articles', id)).values.excerpt === 'QA review excerpt. K', 'keyboard-saved text persisted');
    });

    // 5. Required validation on queue (several missing fields).
    await step('required', async () => {
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      const alert = p.getByRole('alert').filter({ hasText: "Can't queue to publish yet" });
      await alert.waitFor({ timeout: 10000 });
      const text = await alert.innerText();
      note(`refused-queue banner: ${JSON.stringify(text)}`);
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      check(inline.length >= 1, `missing required field shown inline (${inline.join(' | ')})`);
      const missing = ['Cover image', 'Author', 'Published at'].filter(f => text.includes(f) || inline.join(' ').includes(f));
      check(missing.length === 3, `all three missing required fields are named at once (named: ${missing.join(', ') || 'none'})`);
      check((await rec('articles', id)).publishStatus === 'not_published', 'refused queue leaves status unchanged');
      check((await statusTexts()).includes('Saved'), 'save state still says Saved after a refused queue');
      await p.screenshot({ path: `${out}/${env.tag}-authoring-required.png` });
      await alert.getByRole('button', { name: 'Dismiss', exact: true }).click().catch(() => {});
    });

    // 6. Unique validation: duplicate slug (autosave and queue).
    await step('unique', async () => {
      const slugBox = p.getByRole('textbox', { name: 'Slug', exact: true });
      const putsBefore = writes.filter(w => w.m === 'PUT').length;
      await slugBox.fill(takenSlug);
      await p.waitForTimeout(3000);
      const texts = await statusTexts();
      const alerts = await p.getByRole('alert').allInnerTexts();
      note(`duplicate slug → status ${JSON.stringify(texts)}; alerts ${JSON.stringify(alerts)}`);
      check(alerts.some(a => /slug/i.test(a) && /unique|in use|already/i.test(a)), 'duplicate slug is refused with a message naming Slug');
      const slugInvalid = await slugBox.getAttribute('aria-invalid');
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      check(slugInvalid === 'true' || inline.some(t => /slug/i.test(t)), `duplicate slug is marked on the Slug field itself (aria-invalid=${slugInvalid}, inline=${JSON.stringify(inline)})`);
      check(!alerts.some(a => /will be retried/i.test(a)), 'a validation refusal does not promise an automatic retry');
      await p.waitForTimeout(6000);
      const putsAfter = writes.filter(w => w.m === 'PUT').length;
      note(`PUTs during 9 s with a duplicate slug: ${putsAfter - putsBefore}`);
      check(putsAfter - putsBefore <= 2, `no hammering while invalid (${putsAfter - putsBefore} PUTs)`);
      check((await rec('articles', id)).values.slug === slug, 'server kept the unique slug');
      await p.screenshot({ path: `${out}/${env.tag}-authoring-duplicate-slug.png` });
      // Recovery A: put the previously saved slug back (draft == last saved).
      await slugBox.fill(slug);
      await statusIs('Saved', 6000).catch(() => {});
      const afterRevert = await statusTexts();
      const staleAlert = await p.getByRole('alert').filter({ hasText: /unique/i }).count();
      check(afterRevert.includes('Saved') && staleAlert === 0, `restoring the saved slug clears the error (status ${afterRevert.join(' | ')}; stale unique alert ${staleAlert})`);
      if (!afterRevert.includes('Saved')) {
        await p.getByRole('button', { name: 'Retry', exact: true }).first().click().catch(() => {});
        await p.waitForTimeout(1500);
        note(`after clicking Retry with nothing to save: status ${JSON.stringify(await statusTexts())}; unique alert ${await p.getByRole('alert').filter({ hasText: /unique/i }).count()}`);
      }
      // Recovery B: duplicate again, then fix to a new unique slug.
      await slugBox.fill(takenSlug);
      await statusIs("Couldn't save", 8000).catch(() => {});
      await slugBox.fill(`${slug}-b`);
      await statusIs('Saved', 8000).catch(() => {});
      const afterFix = await statusTexts();
      check(afterFix.includes('Saved') && (await rec('articles', id)).values.slug === `${slug}-b`, `fixing the slug to a new unique value autosaves (${afterFix.join(' | ')})`);
      await slugBox.fill(slug);
      await statusIs('Saved', 8000).catch(() => {});
      await p.waitForTimeout(1200);
    });

    // 7. Offline failure → Couldn't save + Retry; then conflict.
    await step('offline', async () => {
      const pattern = `**/api/cms/collections/articles/records/${id}`;
      const handler = r => (r.request().method() === 'PUT' ? r.abort('internetdisconnected') : r.continue());
      await p.route(pattern, handler);
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' offline');
      await statusIs("Couldn't save");
      const alert = await p.getByRole('alert').allInnerTexts();
      check(alert.length > 0 && (await p.getByRole('button', { name: 'Retry', exact: true }).count()) > 0, `offline save failure shows an alert with Retry (${alert.join(' | ')})`);
      await p.screenshot({ path: `${out}/${env.tag}-authoring-offline.png` });
      await p.unroute(pattern, handler);
      await p.getByRole('button', { name: 'Retry', exact: true }).first().click();
      await statusIs('Saved');
      check((await rec('articles', id)).values.excerpt === 'QA review excerpt. K offline', 'Retry persisted the kept edit');
    });
    await step('conflict', async () => {
      const cur = await rec('articles', id);
      const r = await api('PUT', `${articles}/${id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, seoTitle: 'Changed via API' } } });
      check(r.ok, 'concurrent API write accepted');
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' stale');
      await statusIs('Not saved — changed elsewhere');
      check((await p.getByRole('button', { name: 'Reload latest', exact: true }).count()) >= 1, 'conflict offers Reload latest');
      check((await rec('articles', id)).values.excerpt === 'QA review excerpt. K offline', 'stale draft did not overwrite the concurrent write');
      await p.getByRole('button', { name: 'Reload latest', exact: true }).first().click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Reload latest', exact: true }).click();
      await p.waitForTimeout(800);
      check(await p.getByRole('textbox', { name: 'SEO title', exact: true }).inputValue() === 'Changed via API', 'Reload latest shows the concurrent change');
    });

    // 8. Navigate mid-edit (before debounce) and browser reload mid-edit.
    await step('navigate-mid-edit', async () => {
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' nav');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.waitForTimeout(500);
      check(String((await rec('articles', id)).values.excerpt).endsWith(' nav'), 'Back to table mid-debounce flushes the pending edit');
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await ex.waitFor();
      await ex.click(); await ex.press('End'); await ex.type(' reload');
      const d0 = dialogs.length;
      await p.reload();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const persisted = String((await rec('articles', id)).values.excerpt);
      note(`browser reload mid-debounce: beforeunload dialogs=${dialogs.length - d0}; server excerpt ends ${JSON.stringify(persisted.slice(-12))}`);
      check(dialogs.length - d0 >= 1 || persisted.endsWith(' reload'), 'browser reload mid-edit either warns (beforeunload) or the edit is kept');
    });

    // 9. Duplicate → distinct slug, unpublished; then delete the copy via the editor.
    await step('duplicate-delete', async () => {
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
      await p.getByRole('button', { name: 'Duplicate', exact: true }).click();
      await p.waitForFunction(t => [...document.querySelectorAll('input')].some(el => el.value === t), `${title} (copy)`, { timeout: 10000 });
      const copySlug = await p.getByRole('textbox', { name: 'Slug', exact: true }).inputValue();
      check(copySlug === `${slug}-copy`, `duplicate gets a distinct slug (${copySlug})`);
      const all = (await api('GET', `${articles}?limit=500`)).data.records;
      const copy = all.find(r => r.values.slug === copySlug);
      if (copy) created.push(['articles', copy.id]);
      check(copy && copy.publishStatus === 'not_published', `duplicate is a new unpublished record (${copy && copy.publishStatus})`);
      check(copy && copy.values.body === (await rec('articles', id)).values.body, 'duplicate carries the rich-text body');
      // Duplicate again → -copy-2
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await p.getByRole('button', { name: 'Duplicate', exact: true }).click();
      await p.waitForFunction(t => [...document.querySelectorAll('input')].some(el => el.value === t), `${title} (copy)`, { timeout: 10000 });
      await p.waitForTimeout(500);
      const copy2Slug = await p.getByRole('textbox', { name: 'Slug', exact: true }).inputValue();
      const copy2 = (await api('GET', `${articles}?limit=500`)).data.records.find(r => r.values.slug === copy2Slug);
      if (copy2) created.push(['articles', copy2.id]);
      check(copy2Slug === `${slug}-copy-2`, `second duplicate slug is distinct (${copy2Slug})`);
      // Delete copy 2 from the editor (footer Delete; other "Delete" buttons belong to media cards).
      const deletes = p.getByRole('button', { name: 'Delete', exact: true });
      note(`Delete buttons on the editor: ${await deletes.count()} (${(await deletes.evaluateAll(els => els.map(el => el.closest('article,footer,section')?.getAttribute('aria-label') || el.closest('article,footer,section')?.tagName))).join(', ')})`);
      const footerDelete = deletes.last();
      await footerDelete.click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      note(`delete dialog: ${JSON.stringify(await dlg.innerText())}`);
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(Boolean(await rec('articles', copy2.id)), 'cancelled delete keeps the record');
      await footerDelete.click();
      await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const gone = await p.request.get(`${articles}/${copy2.id}`, { headers });
      check(gone.status() === 404, `confirmed delete removes the record (GET ${gone.status()})`);
      check(await p.getByRole('gridcell', { name: copy2Slug, exact: true }).count() === 0, 'deleted record leaves the table');
    });

    // 10. Never dirty on open (spot check: an article, a FAQ, a product).
    await step('never-dirty', async () => {
      const n = writes.length;
      for (const [label, cellIndex] of [['Articles', 4], ['FAQs', 2], ['Products', 3]]) {
        await p.getByRole('button', { name: new RegExp(`^${label}\\s+\\d+$`) }).click();
        await p.getByRole('grid').first().waitFor();
        await p.getByRole('grid').first().getByRole('row').nth(cellIndex).click();
        await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
        await p.waitForTimeout(2000);
        await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      }
      check(writes.length === n, `opening an article, FAQ and product writes nothing (${writes.length - n} writes)`);
    });

    // 11. Explicit-save collection: Cmd/Ctrl+S, dirty guard, typed number validation.
    await step('explicit-save', async () => {
      await p.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
      await p.getByRole('grid').first().waitFor();
      const [resp] = await Promise.all([
        p.waitForResponse(r => r.url().endsWith('/collections/discount-codes/records') && r.request().method() === 'POST'),
        p.getByRole('button', { name: /^New Discount code$/ }).click()
      ]);
      const dc = (await resp.json()).data; created.push(['discount-codes', dc.id]);
      const code = p.getByRole('textbox', { name: 'Code', exact: true });
      await code.waitFor();
      check(await p.getByRole('button', { name: 'Save', exact: true }).count() === 1, 'data collection has an explicit Save button');
      await code.fill(`QAREVIEW${String(stamp).slice(-5)}`);
      await p.getByRole('textbox', { name: 'Description', exact: true }).fill('QA review discount');
      await p.keyboard.press('ControlOrMeta+s');
      await statusIs('Saved');
      check((await rec('discount-codes', dc.id)).values.description === 'QA review discount', 'Cmd/Ctrl+S saves an explicit-save record');
      await p.getByRole('textbox', { name: 'Description', exact: true }).fill('QA review unsaved');
      check((await statusTexts()).includes('Unsaved changes'), 'explicit-save editor shows Unsaved changes');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      const guard = p.getByRole('alertdialog');
      await guard.waitFor({ timeout: 5000 });
      note(`dirty guard: ${JSON.stringify(await guard.innerText())}`);
      await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(await p.getByRole('textbox', { name: 'Description', exact: true }).inputValue() === 'QA review unsaved', 'guard Cancel keeps the unsaved edit');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await guard.getByRole('button', { name: /Discard/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      check((await rec('discount-codes', dc.id)).values.description === 'QA review discount', 'guard Discard drops the unsaved edit (server unchanged)');
      // typed: number field rejects text
      await p.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
      await p.getByRole('gridcell', { name: `QAREVIEW${String(stamp).slice(-5)}`, exact: true }).click();
      const num = p.getByRole('textbox', { name: 'Amount', exact: true }).or(p.getByRole('spinbutton', { name: 'Amount', exact: true })).first();
      if (await num.count()) {
        await num.click();
        await num.press('ControlOrMeta+a');
        await num.pressSequentially('12abc');
        const v = await num.inputValue();
        check(!/abc/.test(v), `number field "Amount" does not accept letters (value ${JSON.stringify(v)})`);
        await num.press('Tab');
        note(`Amount after blur: ${JSON.stringify(await num.inputValue())}`);
        await p.keyboard.press('ControlOrMeta+s');
        await p.waitForTimeout(1200);
        note(`Amount stored: ${JSON.stringify((await rec('discount-codes', dc.id)).values.amount)}`);
      } else note('no Amount input found on discount codes');
      await p.screenshot({ path: `${out}/${env.tag}-authoring-explicit-save.png` });
    });
    return { tag: env.tag, log, dialogs };
  } finally {
    for (const [col, rid] of created) await p.request.delete(`${env.api}/api/cms/collections/${col}/records/${rid}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
