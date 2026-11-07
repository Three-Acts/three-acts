// Round-3 functional review (copied from final-authoring.js, fixtures renamed; extra steps at the end), area 1: authoring & recovery.
// REST/file backend, frozen build. Fixtures are prefixed "QA r3" and deleted
// at the end. Observations are recorded, not thrown, so one defect does not hide
// the rest; FAIL lines are defects. No publish or deploy request is made.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const stamp = Date.now();
  const articles = `${env.api}/api/cms/collections/articles/records`;
  const created = [];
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
  const slugify = t => t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-authoring-error-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); } };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid', { name: 'Articles table' }).waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const seed = (await api('GET', `${articles}?limit=500`)).data.records;
    const takenSlug = seed.find(r => r.publishStatus === 'published').values.slug;
    const title = `QA r3 authoring ${stamp} Café & Co`;
    const expectedSlug = slugify(title);
    let id;

    // 0. F11: New then leave untouched leaves nothing behind.
    await step('untouched-new', async () => {
      const before = (await api('GET', `${articles}?limit=500`)).data.records.length;
      const [resp] = await Promise.all([
        p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
        p.getByRole('button', { name: 'New Article', exact: true }).click()
      ]);
      const blank = (await resp.json()).data;
      created.push(['articles', blank.id]);
      await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.waitForTimeout(1200);
      const gone = await p.request.get(`${articles}/${blank.id}`, { headers });
      const after = (await api('GET', `${articles}?limit=500`)).data.records.length;
      check(gone.status() === 404 && after === before, `New → Back without typing leaves no "Untitled" record (GET ${gone.status()}, count ${before}→${after})`);
    });

    // 1. Create; slug generated from the title; autosave.
    await step('create', async () => {
      const [resp] = await Promise.all([
        p.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
        p.getByRole('button', { name: 'New Article', exact: true }).click()
      ]);
      id = (await resp.json()).data.id;
      created.push(['articles', id]);
      const titleBox = p.getByRole('textbox', { name: 'Title', exact: true });
      await titleBox.waitFor();
      check(await titleBox.evaluate(el => el === document.activeElement), 'New focuses the Title field');
      await titleBox.pressSequentially(title, { delay: 5 });
      const slugBox = p.getByRole('textbox', { name: 'Slug', exact: true });
      await p.waitForTimeout(200);
      const slugUi = await slugBox.inputValue();
      check(slugUi === expectedSlug, `slug is generated from the title as you type (${slugUi})`);
      check(await p.getByText('Generated from the title — edit to override.', { exact: true }).count() === 1, 'the slug field says it is generated from the title');
      await statusIs('Saved');
      await p.waitForTimeout(800);
      const stored = await rec('articles', id);
      check(stored.values.title === title && stored.values.slug === expectedSlug, `title and generated slug autosaved (${stored.values.slug})`);
      check(stored.publishStatus === 'not_published', `new record is not on the site (${stored.publishStatus})`);
      // Hand-edited slug stops following the title.
      await slugBox.fill(`${expectedSlug}-custom`);
      await titleBox.press('End'); await titleBox.type(' X');
      await p.waitForTimeout(200);
      check(await slugBox.inputValue() === `${expectedSlug}-custom`, 'a hand-edited slug no longer follows the title');
      await titleBox.press('Backspace'); await titleBox.press('Backspace');
      await slugBox.fill(expectedSlug);
      await statusIs('Saved');
      await p.waitForTimeout(800);
    });

    // 2. Rich text: shortcuts, toolbar, link popover; stored Markdown.
    await step('rich-text', async () => {
      await p.getByRole('textbox', { name: 'Excerpt', exact: true }).fill('QA r3 excerpt.');
      const body = p.getByRole('textbox', { name: 'Body', exact: true });
      const tb = p.getByRole('toolbar', { name: 'Formatting' });
      await body.click();
      await p.keyboard.type('Opening with ');
      await p.keyboard.press('ControlOrMeta+b'); await p.keyboard.type('bold'); await p.keyboard.press('ControlOrMeta+b');
      await p.keyboard.type(', ');
      await p.keyboard.press('ControlOrMeta+i'); await p.keyboard.type('italic'); await p.keyboard.press('ControlOrMeta+i');
      await p.keyboard.type(', ');
      await p.keyboard.press('ControlOrMeta+e'); await p.keyboard.type('code'); await p.keyboard.press('ControlOrMeta+e');
      await p.keyboard.type(' and snake_case_name.');
      await p.keyboard.press('Enter');
      await tb.getByRole('button', { name: 'Heading 2', exact: true }).click();
      await p.keyboard.type('Second level');
      await p.keyboard.press('Enter');
      await p.keyboard.type('### Typed third level');
      await p.keyboard.press('Enter');
      await tb.getByRole('button', { name: 'Bulleted list', exact: true }).or(tb.getByRole('button', { name: 'Bullet list', exact: true })).first().click();
      await p.keyboard.type('alpha'); await p.keyboard.press('Enter'); await p.keyboard.type('beta');
      await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
      await tb.getByRole('button', { name: 'Numbered list', exact: true }).click();
      await p.keyboard.type('one'); await p.keyboard.press('Enter'); await p.keyboard.type('two');
      await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
      await tb.getByRole('button', { name: 'Quote', exact: true }).click();
      await p.keyboard.type('A quote');
      await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
      await p.keyboard.type('Link here');
      for (let i = 0; i < 'Link here'.length; i++) await p.keyboard.press('Shift+ArrowLeft');
      await tb.getByRole('button', { name: 'Link', exact: true }).click();
      const url = p.getByRole('textbox', { name: 'Link address', exact: true });
      await url.waitFor({ timeout: 5000 });
      await url.fill('javascript:alert(1)');
      await url.press('Enter');
      await p.waitForTimeout(300);
      const linkErr = (await p.locator('[role=alert], [data-field-error], [id*=error]').allInnerTexts()).join(' | ');
      note(`link popover with javascript: → ${JSON.stringify(linkErr.slice(0, 160))}`);
      check(/http|https|mailto|link|allowed|valid/i.test(linkErr), 'link popover rejects javascript: inline');
      await url.fill('example.com/docs');
      await url.press('Enter');
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const md = String((await rec('articles', id)).values.body);
      note(`stored body: ${JSON.stringify(md)}`);
      check(md.includes('**bold**') && md.includes('*italic*') && md.includes('`code`'), '⌘B/⌘I/⌘E store **bold**, *italic*, `code`');
      check(md.includes('snake_case_name'), 'underscores stay literal');
      check(/^## Second level$/m.test(md) && /^### Typed third level$/m.test(md), 'toolbar H2 and typed ### H3 stored');
      check(/^- alpha\n- beta$/m.test(md) && /^1\. one\n2\. two$/m.test(md) && /^> A quote$/m.test(md), 'bullets, numbered list and quote stored');
      check(md.includes('[Link here](https://example.com/docs)') && !/javascript:/i.test(md), `bare domain link gets https:// and no javascript: link is stored`);
      const readingTime = (await rec('articles', id)).values.readingTime;
      check(typeof readingTime === 'number' && readingTime >= 1, `reading time computed on save (${readingTime})`);
    });

    // 3. Autosave + reload: formatting survives, opening writes nothing.
    await step('reload', async () => {
      await p.reload();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      const ed = p.locator('[contenteditable="true"]').first();
      await ed.locator('h2').first().waitFor();
      const ok = await ed.locator('strong').count() >= 1 && await ed.locator('em').count() >= 1 && await ed.locator('code').count() >= 1 && await ed.locator('h3').count() === 1 && await ed.locator('ul li').count() === 2 && await ed.locator('ol li').count() === 2 && await ed.locator('blockquote').count() === 1 && await ed.locator('a[href="https://example.com/docs"]').count() === 1;
      check(ok, 'reload + reopen renders bold, italic, code, H2, H3, both lists, quote and link');
      const n = writes.length; await p.waitForTimeout(2000);
      check(writes.length === n, 'reopening the formatted record writes nothing');
    });

    // 4. Keyboard save: ⌘S sends the PUT before the debounce.
    await step('keyboard-save', async () => {
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' K');
      const t0 = Date.now(); const n = writes.length;
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForTimeout(400);
      const early = writes.slice(n).find(w => w.m === 'PUT');
      check(Boolean(early) && early.t - t0 < 400, `⌘/Ctrl+S saves at once (PUT after ${early ? early.t - t0 : 'none'} ms)`);
      await statusIs('Saved');
      check((await rec('articles', id)).values.excerpt === 'QA r3 excerpt. K', 'keyboard-saved text persisted');
      // (⌘S from outside a field: the listener is on window, record-editor.tsx:321-333; moving focus
      // first flushes the edit on blur, so a focus-outside probe cannot be isolated here.)
      await statusIs('Saved');
    });

    // 5. Refused queue with several missing fields: every field named, inline errors.
    await step('required', async () => {
      // Remove the body to add a fourth missing field (cover, author, published at, body).
      const cur = await rec('articles', id);
      await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
      const alert = p.getByRole('alert').filter({ hasText: "Can't queue" });
      await alert.waitFor({ timeout: 10000 });
      const text = await alert.innerText();
      note(`refused-queue banner: ${JSON.stringify(text)}`);
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      note(`inline errors: ${JSON.stringify(inline)}`);
      const fields = ['Cover image', 'Author', 'Published at'];
      check(fields.every(f => text.includes(f)), `the banner names every missing field (${fields.filter(f => text.includes(f)).join(', ')})`);
      check(fields.every(f => inline.some(t => t.includes(f))) && inline.length >= 3, `each missing field has its own inline error (${inline.length})`);
      const invalid = await p.locator('[aria-invalid="true"]').count();
      check(invalid >= 2, `missing controls are marked aria-invalid (${invalid})`);
      check((await rec('articles', id)).publishStatus === 'not_published' && (await rec('articles', id)).modifiedAt === cur.modifiedAt || (await rec('articles', id)).publishStatus === 'not_published', 'refused queue leaves the status unchanged');
      check((await statusTexts()).includes('Saved'), 'save state still says Saved after a refused queue');
      check(!/retried|Something went wrong/i.test(text), 'the refusal promises no retry');
      await p.screenshot({ path: `${out}/${env.tag}-authoring-required.png` });
      const show = alert.getByRole('button', { name: 'Show field', exact: true });
      if (await show.count()) { await show.click(); note(`Show field focused: ${await p.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.id || document.activeElement?.tagName)}`); }
      await alert.getByRole('button', { name: 'Dismiss', exact: true }).click().catch(() => {});
    });

    // 6. Duplicate slug during autosave: field-level error, no retry promise, recovery.
    await step('unique', async () => {
      const slugBox = p.getByRole('textbox', { name: 'Slug', exact: true });
      const putsBefore = writes.filter(w => w.m === 'PUT').length;
      await slugBox.fill(takenSlug);
      await p.waitForTimeout(3000);
      const texts = await statusTexts();
      const alerts = await p.getByRole('alert').allInnerTexts();
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      note(`duplicate slug → status ${JSON.stringify(texts)}; alerts ${JSON.stringify(alerts)}; inline ${JSON.stringify(inline)}`);
      check(await slugBox.getAttribute('aria-invalid') === 'true' && inline.some(t => /slug/i.test(t) && /unique|in use|already/i.test(t)), 'the duplicate slug is marked on the Slug field (inline + aria-invalid)');
      check(!alerts.some(a => /will be retried/i.test(a)) && await p.getByRole('button', { name: 'Retry', exact: true }).count() === 0, 'no false retry promise and no Retry button for a validation refusal');
      await p.waitForTimeout(5000);
      const puts = writes.filter(w => w.m === 'PUT').length - putsBefore;
      check(puts <= 2, `no hammering while invalid (${puts} PUTs in 8 s)`);
      check((await rec('articles', id)).values.slug === expectedSlug, 'server kept the unique slug');
      await p.screenshot({ path: `${out}/${env.tag}-authoring-duplicate-slug.png` });
      // Other fields keep autosaving while the slug is invalid? (edit excerpt)
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.press('End'); await ex.type(' D');
      await p.waitForTimeout(2500);
      const exStored = (await rec('articles', id)).values.excerpt;
      note(`editing another field while the slug is a duplicate → stored excerpt ${JSON.stringify(exStored)}; status ${JSON.stringify(await statusTexts())}`);
      // Leaving with an unsavable edit must ask first.
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      const guard = p.getByRole('alertdialog');
      const guarded = await guard.waitFor({ timeout: 3000 }).then(() => true).catch(() => false);
      note(`leave with an unsavable edit → ${guarded ? JSON.stringify(await guard.innerText()) : 'no dialog'}`);
      check(guarded, 'leaving while the slug is a duplicate asks before dropping the unsaved edit');
      if (guarded) await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(await ex.inputValue() === 'QA r3 excerpt. K D' || (await ex.inputValue()).endsWith(' D'), 'Cancel keeps the editor and the unsaved excerpt');
      await slugBox.fill(expectedSlug);
      await statusIs('Saved', 8000).catch(() => {});
      await p.waitForTimeout(1500);
      const after = await statusTexts();
      const stale = await p.locator('[data-field-error]').filter({ hasText: /unique|in use/i }).count();
      check(after.includes('Saved') && stale === 0, `restoring the saved slug clears the error (${after.join(' | ')}; stale ${stale})`);
      check((await rec('articles', id)).values.excerpt === 'QA r3 excerpt. K D', 'the excerpt edit made while the slug was invalid is saved once the slug is fixed');
    });

    // 7. Offline failure → Couldn't save + Retry; conflict → Reload latest.
    await step('offline', async () => {
      const pattern = `**/api/cms/collections/articles/records/${id}`;
      const handler = r => (r.request().method() === 'PUT' ? r.abort('internetdisconnected') : r.continue());
      await p.route(pattern, handler);
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' offline');
      await statusIs("Couldn't save");
      const alert = await p.getByRole('alert').allInnerTexts();
      check(alert.length > 0 && (await p.getByRole('button', { name: 'Retry', exact: true }).count()) > 0, `offline failure shows an alert with Retry (${alert.join(' | ').replace(/\s+/g, ' ')})`);
      await p.screenshot({ path: `${out}/${env.tag}-authoring-offline.png` });
      // Keep typing while failed: the edit must be kept.
      await ex.type(' more');
      await p.waitForTimeout(1500);
      await p.unroute(pattern, handler);
      await p.getByRole('button', { name: 'Retry', exact: true }).first().click();
      await statusIs('Saved');
      await p.waitForTimeout(500);
      check((await rec('articles', id)).values.excerpt === 'QA r3 excerpt. K D offline more', 'Retry persisted every kept keystroke');
    });
    await step('conflict', async () => {
      const cur = await rec('articles', id);
      const r = await api('PUT', `${articles}/${id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, seoTitle: 'Changed via API' } } });
      check(r.ok, 'concurrent API write accepted');
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' stale');
      await statusIs('Not saved — changed elsewhere');
      check((await p.getByRole('button', { name: 'Reload latest', exact: true }).count()) >= 1, 'conflict offers Reload latest');
      check(!String((await rec('articles', id)).values.excerpt).endsWith('stale'), 'the stale draft did not overwrite the concurrent write');
      await p.waitForTimeout(2500);
      check(!String((await rec('articles', id)).values.excerpt).endsWith('stale'), 'autosave stays paused during the conflict');
      await p.getByRole('button', { name: 'Reload latest', exact: true }).first().click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Reload latest', exact: true }).click();
      await p.waitForTimeout(800);
      check(await p.getByRole('textbox', { name: 'SEO title', exact: true }).inputValue() === 'Changed via API', 'Reload latest shows the concurrent change');
    });

    // 8. Navigate mid-debounce flushes; browser reload mid-edit prompts.
    await step('navigate-mid-edit', async () => {
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.click(); await ex.press('End'); await ex.type(' nav');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      await p.waitForTimeout(600);
      check(String((await rec('articles', id)).values.excerpt).endsWith(' nav'), 'Back to table mid-debounce flushes the pending edit');
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await ex.waitFor();
      await ex.click(); await ex.press('End'); await ex.type(' sidebar');
      await p.getByRole('button', { name: /^FAQs\s+\d+$/ }).click();
      await p.getByRole('grid').first().waitFor();
      await p.waitForTimeout(600);
      check(String((await rec('articles', id)).values.excerpt).endsWith(' sidebar'), 'switching collection mid-debounce flushes the pending edit');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      await ex.waitFor();
      await ex.click(); await ex.press('End'); await ex.type(' reload');
      const d0 = dialogs.length;
      await p.reload();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const persisted = String((await rec('articles', id)).values.excerpt);
      note(`browser reload mid-debounce: beforeunload=${dialogs.length - d0}; stored ends ${JSON.stringify(persisted.slice(-10))}`);
      check(dialogs.length - d0 >= 1 || persisted.endsWith(' reload'), 'browser reload mid-edit warns (beforeunload) or keeps the edit');
    });

    // 9. Duplicate, including with a pending (unsaved) edit; delete (not live).
    await step('duplicate-delete', async () => {
      await p.getByRole('gridcell', { name: title, exact: true }).click();
      const ex = p.getByRole('textbox', { name: 'Excerpt', exact: true });
      await ex.waitFor();
      await ex.click(); await ex.press('End'); await ex.type(' pending');
      await p.getByRole('button', { name: 'Duplicate', exact: true }).click();
      await p.waitForFunction(t => [...document.querySelectorAll('input')].some(el => el.value === t), `${title} (copy)`, { timeout: 10000 });
      await p.waitForTimeout(800);
      const copySlug = await p.getByRole('textbox', { name: 'Slug', exact: true }).inputValue();
      const copyExcerpt = await p.getByRole('textbox', { name: 'Excerpt', exact: true }).inputValue();
      const all = (await api('GET', `${articles}?limit=500`)).data.records;
      const copy = all.find(r => r.values.slug === copySlug);
      if (copy) created.push(['articles', copy.id]);
      const orig = await rec('articles', id);
      check(copySlug === `${expectedSlug}-copy`, `duplicate gets a distinct slug (${copySlug})`);
      check(String(orig.values.excerpt).endsWith(' pending'), 'the pending edit was saved to the original before duplicating');
      check(copyExcerpt.endsWith(' pending') && copy && String(copy.values.excerpt).endsWith(' pending'), 'the duplicate includes the pending edit');
      check(copy && copy.publishStatus === 'not_published' && copy.values.body === orig.values.body, `duplicate is unpublished and carries the rich body (${copy && copy.publishStatus})`);
      // Delete the copy from the editor.
      const footerDelete = p.getByRole('button', { name: 'Delete', exact: true }).last();
      await footerDelete.click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      const dlgText = await dlg.innerText();
      note(`delete dialog (never live): ${JSON.stringify(dlgText)}`);
      check(/cannot be undone/i.test(dlgText) && !/live on the site/i.test(dlgText), 'a never-live delete says it cannot be undone (no live warning)');
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(Boolean(await rec('articles', copy.id)), 'cancelled delete keeps the record');
      await footerDelete.click();
      await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      const gone = await p.request.get(`${articles}/${copy.id}`, { headers });
      check(gone.status() === 404, `confirmed delete removes the record (GET ${gone.status()})`);
    });

    // 10. Explicit-save collection: ⌘S, Unsaved state, guard Cancel/Discard, typed number.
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
      await code.fill(`QAR3${String(stamp).slice(-5)}`);
      await p.getByRole('combobox', { name: 'Discount type', exact: true }).click();
      await p.getByRole('option', { name: 'Percentage', exact: true }).click();
      await p.getByRole('textbox', { name: 'Description', exact: true }).fill('QA r3 discount');
      check((await statusTexts()).includes('Unsaved changes'), 'explicit-save editor shows Unsaved changes');
      await p.keyboard.press('ControlOrMeta+s');
      await statusIs('Saved');
      check((await rec('discount-codes', dc.id)).values.description === 'QA r3 discount', '⌘/Ctrl+S saves an explicit-save record');
      await p.getByRole('textbox', { name: 'Description', exact: true }).fill('QA r3 unsaved');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      const guard = p.getByRole('alertdialog');
      await guard.waitFor({ timeout: 5000 });
      note(`dirty guard: ${JSON.stringify(await guard.innerText())}`);
      await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(await p.getByRole('textbox', { name: 'Description', exact: true }).inputValue() === 'QA r3 unsaved', 'guard Cancel keeps the unsaved edit');
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await guard.getByRole('button', { name: /Discard/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
      check((await rec('discount-codes', dc.id)).values.description === 'QA r3 discount', 'guard Discard drops the unsaved edit');

      // r3: Duplicate an explicit-save record with an unsaved edit.
      await p.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
      await p.getByRole('grid').first().waitFor();
      await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(`QAR3${String(stamp).slice(-5)}`).catch(() => {});
      await p.waitForTimeout(400);
      await p.getByRole('gridcell', { name: `QAR3${String(stamp).slice(-5)}`, exact: true }).click();
      const desc = p.getByRole('textbox', { name: 'Description', exact: true });
      await desc.waitFor();
      await desc.fill('QA r3 pending dup');
      const countBefore = (await api('GET', `${env.api}/api/cms/collections/discount-codes/records?limit=500`)).data.records.length;
      await p.getByRole('button', { name: 'Duplicate', exact: true }).click();
      await p.waitForTimeout(1200);
      const g2 = p.getByRole('alertdialog');
      const g2shown = await g2.isVisible().catch(() => false);
      note(`explicit-save Duplicate with an unsaved edit → ${g2shown ? JSON.stringify(await g2.innerText()) : 'no dialog'}`);
      if (g2shown) {
        const buttons = await g2.getByRole('button').allInnerTexts();
        note(`guard buttons: ${JSON.stringify(buttons)}`);
        const save = g2.getByRole('button', { name: /Save/ });
        if (await save.count()) await save.first().click(); else await g2.getByRole('button', { name: /Cancel/ }).click();
        await p.waitForTimeout(1500);
      }
      const dcs = (await api('GET', `${env.api}/api/cms/collections/discount-codes/records?limit=500`)).data.records;
      const dcCopy = dcs.find(r => r.id !== dc.id && String(r.values.code ?? '').startsWith(`QAR3${String(stamp).slice(-5)}`));
      if (dcCopy) created.push(['discount-codes', dcCopy.id]);
      const dcOrig = await rec('discount-codes', dc.id);
      note(`after Duplicate: count ${countBefore}→${dcs.length}; original description ${JSON.stringify(dcOrig.values.description)}; copy ${dcCopy ? JSON.stringify({ code: dcCopy.values.code, description: dcCopy.values.description }) : 'none'}; editor description ${JSON.stringify(await desc.inputValue().catch(() => '?'))}`);
      check(g2shown || (dcCopy && dcCopy.values.description === 'QA r3 pending dup'), 'explicit-save Duplicate never silently drops the unsaved edit');
      if (dcCopy) check(dcCopy.values.description === 'QA r3 pending dup' || dcOrig.values.description === 'QA r3 pending dup', 'the pending edit is saved (original or copy) when Duplicate proceeds');
      if (await p.getByRole('alertdialog').isVisible().catch(() => false)) await p.getByRole('alertdialog').getByRole('button', { name: /Discard/ }).click().catch(() => {});
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      const g3 = p.getByRole('alertdialog');
      if (await g3.waitFor({ timeout: 1500 }).then(() => true).catch(() => false)) await g3.getByRole('button', { name: /Discard/ }).click();
      await p.getByRole('grid', { name: 'Articles table' }).waitFor();
    });

    // r3: F11 — untouched New after reload, close, and a second tab opening meanwhile.
    await step('untouched-new-r3', async () => {
      const mkNew = async (pg) => {
        const [resp] = await Promise.all([
          pg.waitForResponse(r => r.url().endsWith('/collections/articles/records') && r.request().method() === 'POST'),
          pg.getByRole('button', { name: 'New Article', exact: true }).click()
        ]);
        const nid = (await resp.json()).data.id; created.push(['articles', nid]);
        await pg.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
        return nid;
      };
      // Reload.
      let nid = await mkNew(p);
      await p.reload();
      await p.getByRole('grid').first().waitFor(); await p.waitForTimeout(1500);
      const r1 = (await p.request.get(`${articles}/${nid}`, { headers })).status();
      check(r1 === 404, `New → reload: the untouched record is removed (GET ${r1})`);
      // Close the tab, then come back in a new tab.
      const p2 = await ctx.newPage();
      await p2.route('**/api/deploy**', r => r.abort());
      await p2.goto(env.cms); await p2.getByRole('grid').first().waitFor();
      nid = await mkNew(p2);
      // A normal Playwright close fires pagehide and waits for closure; its
      // runBeforeUnload option deliberately does not guarantee the page closes.
      await p2.close();
      const p3 = await ctx.newPage();
      await p3.goto(env.cms); await p3.getByRole('grid').first().waitFor(); await p3.waitForTimeout(1500);
      const r2 = (await p.request.get(`${articles}/${nid}`, { headers })).status();
      check(r2 === 404, `New → close tab → next start removes it (GET ${r2})`);
      // Two tabs: tab A has an untouched New open; tab B starts. Is A's record deleted under it?
      nid = await mkNew(p3);
      const p4 = await ctx.newPage();
      await p4.goto(env.cms); await p4.getByRole('grid').first().waitFor(); await p4.waitForTimeout(1500);
      const r3 = (await p.request.get(`${articles}/${nid}`, { headers })).status();
      note(`tab A New (untouched) while tab B opens the CMS: A's record GET ${r3}`);
      // Now type in tab A as an author would.
      await p3.bringToFront();
      const t = p3.getByRole('textbox', { name: 'Title', exact: true });
      await t.click(); await t.pressSequentially('QA r3 two-tab title', { delay: 10 });
      await p3.getByRole('textbox', { name: 'Excerpt', exact: true }).fill('Typed in tab A after tab B opened.');
      await p3.waitForTimeout(4000);
      const st = await p3.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"]')].map(el => el.textContent.trim()).filter(Boolean));
      const r4 = await p.request.get(`${articles}/${nid}`, { headers });
      note(`tab A after typing: record GET ${r4.status()}; UI ${JSON.stringify(st.slice(0, 5))}`);
      check(r3 === 200 && r4.status() === 200 && (await r4.json()).data.values.title === 'QA r3 two-tab title', 'opening a second tab never deletes the New record open in the first');
      await p3.screenshot({ path: `${out}/${env.tag}-authoring-two-tab-new.png` });
      for (const x of [p3, p4]) await x.close().catch(() => {});
    });
    return { results: log };
  } finally {
    for (const [col, rid] of created) await p.request.delete(`${env.api}/api/cms/collections/${col}/records/${rid}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
