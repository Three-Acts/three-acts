// Round-3 functional review, area 3 (+1, 4): references stored by slug.
// N2 end to end (never-live and live), N1 (reference inline error), N3 (delete
// warnings, editor + bulk), revert-to-live and unpublish of a referenced record,
// products referenced by reviews, unavailable-reference replacement.
// Fixtures "QA r3 ref …" are created through the API and deleted in `finally`.
// Category promotion only when the article-categories queue holds just the fixture.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
  const writes = [];
  p.on('response', async r => { const m = r.request().method(); if (r.url().includes('/api/cms/') && !['GET', 'OPTIONS'].includes(m)) writes.push({ m, u: r.url(), s: r.status() }); });
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const statusTexts = () => p.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(el => el.textContent.trim()).filter(Boolean));
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const mk = async (c, values) => { const r = await api('POST', col(c), { values }); if (!r.ok) throw new Error(`create ${c}: ${JSON.stringify(r.error)}`); created.push([c, r.data.id]); return r.data; };
  const pub = async c => (await (await p.request.get(`${env.api}/api/content/collections/${c}/records?limit=500`)).json()).data.records;
  const back = async () => { const b = p.getByRole('button', { name: 'Back to table', exact: true }); if (await b.isVisible().catch(() => false)) await b.click(); await p.getByRole('grid').first().waitFor(); };
  const openIn = async (sidebar, name) => {
    await back();
    await p.getByRole('button', { name: new RegExp(`^${sidebar}\\s+\\d+$`) }).click();
    await p.getByRole('grid').first().waitFor();
    const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
    if (await s.isVisible().catch(() => false)) { await s.fill(name); await p.waitForTimeout(350); }
    await p.getByRole('gridcell', { name, exact: true }).first().click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(600);
  };
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-ref-error-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); } };
  const promote = async (c, id) => {
    await api('POST', `${env.api}/api/cms/collections/${c}/status`, { recordIds: [id], publishStatus: 'queued_to_publish' });
    const q = (await api('GET', `${col(c)}?limit=1000`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
    if (q.length !== 1 || q[0].id !== id) { note(`${c} queue holds others (${q.length}); not promoted`); return false; }
    const r = await api('POST', `${env.api}/api/cms/publish`, { collectionId: c });
    return Boolean(r.ok);
  };
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    // Fixtures: author A (never live, slug follows the name), articles X and Y by A; X also in category C.
    const aName = `QA r3 ref authr ${stamp}`;
    const aSlug = aName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const A = await mk('authors', { name: aName, slug: aSlug, bio: 'Bio.' });
    const B = await mk('authors', { name: `QA r3 ref spare ${stamp}`, slug: `qa-r3-ref-spare-${stamp}`, bio: 'Spare.' });
    const cName = `QA r3 ref cat ${stamp}`;
    const C = await mk('article-categories', { name: cName, slug: `qa-r3-ref-cat-${stamp}`, description: 'Cat.' });
    const X = await mk('articles', { title: `QA r3 ref article X ${stamp}`, slug: `qa-r3-ref-x-${stamp}`, author: aSlug, category: C.values.slug });
    const Y = await mk('articles', { title: `QA r3 ref article Y ${stamp}`, slug: `qa-r3-ref-y-${stamp}`, author: aSlug });
    await p.reload();
    await p.getByRole('grid').first().waitFor();

    // N2 (never live): "Used by", no auto-rename, hand edit refused inline with names.
    await step('n2-never-live', async () => {
      await openIn('Authors', aName);
      const usesNote = p.locator('[data-reference-uses]');
      await usesNote.waitFor({ timeout: 10000 });
      const t = await usesNote.innerText();
      note(`Used-by note: ${JSON.stringify(t)}`);
      check(/Used by 2 articles/.test(t) && t.includes(X.values.title) && t.includes(Y.values.title), 'slug field says "Used by 2 articles" and names both');
      check(await p.getByText('Generated from the title — edit to override.', { exact: true }).count() === 0, 'a referenced slug is not described as generated from the name');
      const nameBox = p.getByRole('textbox', { name: 'Name', exact: true });
      const slugBox = p.getByRole('textbox', { name: 'Slug', exact: true });
      await nameBox.fill(aName.replace('authr', 'author'));
      await statusIs('Saved'); await p.waitForTimeout(700);
      const a1 = await rec('authors', A.id);
      check(a1.values.slug === aSlug && await slugBox.inputValue() === aSlug && a1.values.name.includes('author'), `fixing the name keeps the referenced slug (${a1.values.slug})`);
      // Hand edit of the slug.
      const putsBefore = writes.length;
      await slugBox.fill(`${aSlug}-moved`);
      const err = p.locator('[data-field-error]').filter({ hasText: /used by/i });
      await err.waitFor({ timeout: 10000 });
      const et = await err.innerText();
      note(`inline slug refusal: ${JSON.stringify(et)}`);
      check(et.includes(X.values.title) && et.includes(Y.values.title), 'the refusal is on the slug field and names both articles');
      check(await slugBox.getAttribute('aria-invalid') === 'true', 'slug control aria-invalid');
      check((await rec('authors', A.id)).values.slug === aSlug, 'stored slug did not move');
      note(`save state after refusal: ${JSON.stringify(await statusTexts())}; writes ${JSON.stringify(writes.slice(putsBefore).map(w => w.s))}`);
      await p.screenshot({ path: `${out}/${env.tag}-ref-slug-refused.png` });
      // Another edit while the slug is refused.
      const bio = p.getByRole('textbox', { name: 'Bio', exact: true });
      await bio.fill('Bio edited while the slug is refused.');
      await p.waitForTimeout(2500);
      const midBio = (await rec('authors', A.id)).values.bio;
      note(`bio stored while the slug is refused: ${JSON.stringify(midBio)}; state ${JSON.stringify(await statusTexts())}`);
      // Back with the refused slug pending.
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      await p.waitForTimeout(800);
      const guard = p.getByRole('alertdialog');
      const guardShown = await guard.isVisible().catch(() => false);
      const guardText = guardShown ? await guard.innerText() : '';
      note(`Back with a refused slug: guard ${guardShown} ${JSON.stringify(guardText.slice(0, 200))}; still in editor ${await p.getByRole('button', { name: 'Back to table', exact: true }).isVisible()}`);
      check(guardShown || await p.getByRole('button', { name: 'Back to table', exact: true }).isVisible(), 'leaving with the refused slug does not silently drop the edits');
      if (guardShown) { const cancel = guard.getByRole('button', { name: /Cancel|Keep editing|Stay/ }).first(); await cancel.click(); await p.waitForTimeout(300); }
      // Restore the slug: the refusal clears and the bio saves.
      await slugBox.fill(aSlug);
      await statusIs('Saved'); await p.waitForTimeout(800);
      const a2 = await rec('authors', A.id);
      check(await err.count() === 0 && a2.values.slug === aSlug && a2.values.bio === 'Bio edited while the slug is refused.', `restoring the slug clears the refusal and saves the other edit (bio ${JSON.stringify(a2.values.bio)})`);
      // Open the article from the note.
      await usesNote.getByRole('button', { name: X.values.title, exact: true }).click();
      await p.waitForFunction(title => document.querySelector('[data-record-heading]')?.textContent?.trim() === title, X.values.title, { timeout: 10000 });
      check(true, 'the article opens from the Used-by note');
    });

    // API refuses the slug move directly.
    await step('n2-api', async () => {
      const cur = await rec('authors', A.id);
      const r = await api('PUT', `${col('authors')}/${A.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, slug: `${aSlug}-api` } } });
      note(`API PUT moving a referenced slug: ok=${r.ok} ${r.error?.code} ${JSON.stringify(r.error?.message)}`);
      check(!r.ok && r.error?.code === 'validation' && /used by 2 articles/i.test(r.error.message), 'API refuses a referenced slug move and names the uses');
      // Bulk status endpoint and import can't move values; a delete is still allowed by the API (N3 is a warning).
    });

    // N3: delete warnings, editor and bulk.
    await step('n3-delete', async () => {
      await openIn('Authors', aName.replace('authr', 'author'));
      await p.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
      const dlg = p.getByRole('alertdialog');
      await dlg.waitFor();
      const t = await dlg.innerText();
      note(`editor delete dialog: ${JSON.stringify(t)}`);
      check(/Used by 2 articles — their author will show as unavailable/.test(t), 'editor delete names the 2 articles that use it');
      await dlg.getByRole('button', { name: 'Cancel', exact: true }).click();
      await back();
      const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await s.fill('QA r3 ref');
      await p.waitForTimeout(400);
      await p.getByRole('button', { name: 'Select', exact: true }).click();
      for (const r of [A, B]) await p.locator(`[role="row"][data-record-id="${r.id}"]`).click();
      await p.getByRole('main').getByRole('button', { name: 'Delete', exact: true }).first().click();
      const bd = p.getByRole('alertdialog');
      await bd.waitFor();
      const bt = await bd.innerText();
      note(`bulk delete dialog (1 referenced of 2): ${JSON.stringify(bt)}`);
      check(/used by|article/i.test(bt) && /2 articles|1 of the 2/i.test(bt), 'bulk delete warns about the referenced author');
      await p.screenshot({ path: `${out}/${env.tag}-ref-bulk-delete.png` });
      await bd.getByRole('button', { name: 'Cancel', exact: true }).click();
      check((await api('GET', `${col('authors')}/${A.id}`)).ok, 'Cancel deletes nothing');
      await p.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => {});
    });

    // N2 (live) + revert-to-live + unpublish of a referenced category.
    await step('n2-live', async () => {
      if (!(await promote('article-categories', C.id))) return;
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await openIn('Article categories', cName);
      const slugBox = p.getByRole('textbox', { name: 'Slug', exact: true });
      const usesText = await p.locator('[data-reference-uses]').innerText({ timeout: 8000 }).catch(() => '');
      check(/Used by 1 article/.test(usesText), `live category shows "Used by 1 article" (${JSON.stringify(usesText.split('\n')[0])})`);
      await slugBox.fill(`${C.values.slug}-new`);
      const err = p.locator('[data-field-error]').filter({ hasText: /used by/i });
      await err.waitFor({ timeout: 10000 });
      const live = await p.getByText(/This is live at/).innerText().catch(() => '');
      note(`live slug edit: refusal ${JSON.stringify(await err.innerText())}; live warning ${JSON.stringify(live.slice(0, 120))}`);
      check((await rec('article-categories', C.id)).values.slug === C.values.slug && (await rec('articles', X.id)).values.category === C.values.slug, 'live referenced slug is refused; the article keeps a valid category');
      await p.screenshot({ path: `${out}/${env.tag}-ref-live-slug-refused.png` });
      await slugBox.fill(C.values.slug);
      await statusIs('Saved'); await p.waitForTimeout(600);
      // Unpublish a referenced live category: does the dialog mention the article?
      await p.locator('header').getByRole('button', { name: 'More publish options', exact: true }).first().click().catch(() => {});
      const unpub = p.getByRole('menuitem', { name: 'Unpublish', exact: true });
      if (await unpub.isVisible().catch(() => false)) {
        await unpub.click();
        const ud = p.getByRole('alertdialog'); await ud.waitFor();
        const ut = await ud.innerText();
        note(`unpublish dialog for a referenced live category: ${JSON.stringify(ut)}`);
        check(/used by|article/i.test(ut), 'unpublishing a referenced live record says which records point at it');
        await ud.getByRole('button', { name: 'Cancel', exact: true }).click();
      } else { await p.keyboard.press('Escape'); note('Unpublish menu item not found in header menu'); }
    });

    await step('revert-refused', async () => {
      const dName = `QA r3 ref catD ${stamp}`;
      const D = await mk('article-categories', { name: dName, slug: `qa-r3-ref-catd-${stamp}`, description: 'D.' });
      if (!(await promote('article-categories', D.id))) return;
      // Rename the live, unreferenced slug (allowed), then point an article at the new slug.
      const cur = await rec('article-categories', D.id);
      const moved = await api('PUT', `${col('article-categories')}/${D.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, publishStatus: 'draft', values: { ...cur.values, slug: `qa-r3-ref-catd-${stamp}-v2` } } });
      check(moved.ok, 'an unreferenced live slug can still be changed (draft)');
      const Z = await mk('articles', { title: `QA r3 ref article Z ${stamp}`, slug: `qa-r3-ref-z-${stamp}`, author: B.values.slug, category: `qa-r3-ref-catd-${stamp}-v2` });
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await openIn('Article categories', dName);
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.waitForTimeout(2500);
      const d2 = await rec('article-categories', D.id);
      const z2 = await rec('articles', Z.id);
      const shown = (await p.getByRole('main').innerText()).match(/[^\n]*(used by|can't|Not saved|refus)[^\n]*/gi) || [];
      note(`revert-to-live that would move a referenced slug: stored ${d2.values.slug} (${d2.publishStatus}); article ${z2.values.category}; UI ${JSON.stringify(shown.slice(0, 4))}; state ${JSON.stringify(await statusTexts())}; slug box ${await p.getByRole('textbox', { name: 'Slug', exact: true }).inputValue()}`);
      check(z2.values.category === d2.values.slug, 'revert never orphans the article that uses the draft slug');
      check(shown.some(s => /used by/i.test(s)), 'the refused revert is explained in the editor');
      await p.screenshot({ path: `${out}/${env.tag}-ref-revert-refused.png` });
    });

    // N1: reference fields get an inline error on a refused queue.
    await step('n1-author-inline', async () => {
      const W = await mk('articles', { title: `QA r3 ref bare ${stamp}`, slug: `qa-r3-ref-bare-${stamp}` });
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await openIn('Articles', W.values.title);
      await p.locator('header').getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByRole('alert').filter({ hasText: "Can't queue" }).waitFor({ timeout: 10000 });
      const inline = await p.locator('[data-field-error]').allInnerTexts();
      note(`inline errors: ${JSON.stringify(inline)}`);
      check(inline.some(t => /Author/.test(t)), 'Author has its own inline error');
      const authorInvalid = await p.getByRole('combobox', { name: 'Author', exact: true }).getAttribute('aria-invalid');
      check(authorInvalid === 'true', `Author combobox aria-invalid (${authorInvalid})`);
      const described = await p.getByRole('combobox', { name: 'Author', exact: true }).evaluate(el => (el.getAttribute('aria-describedby') || '').split(' ').map(id => document.getElementById(id)?.textContent || '').join(' | '));
      note(`Author aria-describedby text: ${JSON.stringify(described)}`);
      await p.screenshot({ path: `${out}/${env.tag}-ref-n1-author-inline.png` });
      // Picking an author clears the inline error.
      await p.getByRole('combobox', { name: 'Author', exact: true }).click();
      await p.getByRole('option', { name: /^Maya Rosenberg/ }).first().click();
      await p.waitForTimeout(300);
      check(!(await p.locator('[data-field-error]').allInnerTexts()).some(t => /Author/.test(t)), 'choosing an author clears its inline error');
      await statusIs('Saved');
    });

    // Unavailable reference: table marker, editor "(unavailable)", replacement by name.
    await step('unavailable', async () => {
      const U = await mk('articles', { title: `QA r3 ref unknown ${stamp}`, slug: `qa-r3-ref-unknown-${stamp}`, author: 'qa-r3-nobody', category: C.values.slug });
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await back();
      await p.getByRole('button', { name: /^Articles\s+\d+$/ }).click();
      await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(U.values.title);
      await p.waitForTimeout(350);
      const row = (await p.getByRole('grid', { name: 'Articles table' }).getByRole('row').nth(1).innerText()).replace(/\s+/g, ' ');
      note(`table row with unknown author: ${JSON.stringify(row)}`);
      check(/missing|unavailable/i.test(row) && row.includes(cName), 'table marks the missing author and shows the category by name');
      await p.getByRole('gridcell', { name: U.values.title, exact: true }).click();
      await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
      const n = writes.length; await p.waitForTimeout(1500);
      const cb = await p.getByRole('combobox', { name: 'Author', exact: true }).innerText();
      check(/unavailable/.test(cb) && writes.length === n, `editor shows "(unavailable)" and opening writes nothing (${JSON.stringify(cb.trim())})`);
      await p.getByRole('combobox', { name: 'Author', exact: true }).click();
      await p.getByRole('option', { name: new RegExp(`^QA r3 ref spare ${stamp}`) }).first().click();
      await statusIs('Saved'); await p.waitForTimeout(600);
      check((await rec('articles', U.id)).values.author === B.values.slug, 'replacement picked by name stores the slug');
    });

    // Products referenced by reviews/testimonials: slug move refused, picker by name.
    await step('product-refs', async () => {
      const P = await mk('products', { title: `QA r3 ref product ${stamp}`, slug: `qa-r3-ref-product-${stamp}`, sku: `QA-R3-${stamp}` });
      const R = await mk('product-reviews', { title: `QA r3 ref review ${stamp}`, product: P.values.slug, customerName: 'QA', rating: '5' }).catch(e => { note(String(e.message)); return null; });
      const T = await mk('testimonials', { customerName: `QA r3 ref quote ${stamp}`, quote: 'Q.', product: P.values.slug });
      const cur = await rec('products', P.id);
      const r = await api('PUT', `${col('products')}/${P.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, slug: `${P.values.slug}-x` } } });
      note(`product slug move with ${R ? 'a review and ' : ''}a testimonial: ${JSON.stringify(r.error?.message ?? 'ok')}`);
      check(!r.ok && /used by/i.test(r.error?.message ?? ''), 'a product slug used by reviews/testimonials cannot move');
      await p.reload(); await p.getByRole('grid').first().waitFor();
      await openIn('Testimonials', T.values.customerName);
      const pc = await p.getByRole('combobox', { name: 'Product', exact: true }).innerText();
      check(pc.includes(P.values.title), `testimonial Product picker shows the product name (${JSON.stringify(pc.trim())})`);
      await back();
      if (R) {
        await openIn('Product reviews', R.values.title);
        const rc = await p.getByRole('combobox', { name: 'Product', exact: true }).innerText();
        check(rc.includes(P.values.title), `review Product picker shows the product name (${JSON.stringify(rc.trim())})`);
        await back();
      }
      await openIn('Products', P.values.title);
      const pu = await p.locator('[data-reference-uses]').innerText({ timeout: 8000 }).catch(() => '');
      note(`product Used-by note: ${JSON.stringify(pu)}`);
      check(/Used by/.test(pu) && /testimonial/i.test(pu), 'product slug field says who uses it');
    });

    return { log };
  } finally {
    for (const [c, id] of [...created].reverse()) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
