// Independent functional review (round 2), area 3: media & relationships.
// Fixtures: a "QA review media" article and product (API-created, deleted at the end).
// No publish or deploy request.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195' }, page.cmsAuditEnv || {}, { tag: 'review' });
  const out = '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-media-error-${name}.png` }).catch(() => {}); } };
  const statusIs = (label, timeout = 15000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const svg = (fill, w = 320, h = 180) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${fill}"/></svg>`);
  const openRecord = async (sidebar, name) => {
    await p.getByRole('button', { name: new RegExp(`^${sidebar}\\s+\\d+$`) }).click();
    await p.getByRole('grid').first().waitFor();
    await p.getByRole('gridcell', { name, exact: true }).click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(500);
  };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('button', { name: 'Publish site', exact: true }).waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-review@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const artTitle = `QA review media article ${stamp}`;
    const art = (await api('POST', col('articles'), { values: { title: artTitle, slug: `qa-review-media-${stamp}`, excerpt: 'QA media.', body: 'Body.' } })).data;
    created.push(['articles', art.id]);
    const cats = (await api('GET', `${col('product-categories')}?limit=100`)).data.records;
    const prodTitle = `QA review media product ${stamp}`;
    const prod = (await api('POST', col('products'), { values: { title: prodTitle, slug: `qa-review-media-product-${stamp}`, sku: `QA-REV-${stamp}`, category: cats[0].values.slug, price: 10, currency: 'ZAR', availability: 'in_stock', shortDescription: 'QA product.' } })).data;
    created.push(['products', prod.id]);
    await p.reload();
    await p.getByRole('grid').first().waitFor();

    // 1. Cover image upload + alt text; wrong type refused.
    await step('cover', async () => {
      await openRecord('Articles', artTitle);
      const cover = p.locator('input[type=file][accept="image/*"]').first();
      await cover.setInputFiles({ name: 'qa-not-an-image.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
      await p.waitForTimeout(1200);
      const refusal = (await p.locator('[role=alert], [role=status], [data-sonner-toast]').allInnerTexts()).filter(t => /image|accept|type|file/i.test(t));
      check(refusal.length > 0, `a PDF dropped on the image field is refused visibly (${refusal.join(' | ').replace(/\s+/g, ' ')})`);
      check(!(await rec('articles', art.id)).values.coverImage, 'refused file stored nothing');
      await cover.setInputFiles({ name: `qa-cover-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#2a6') });
      await p.getByRole('textbox', { name: `Alt text for qa-cover-${stamp}.svg` }).waitFor({ timeout: 15000 });
      await p.getByRole('textbox', { name: `Alt text for qa-cover-${stamp}.svg` }).fill('QA green cover');
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = JSON.parse(String((await rec('articles', art.id)).values.coverImage));
      note(`stored cover: ${JSON.stringify(stored)}`);
      check(stored.alt === 'QA green cover' && /\/api\/uploads\//.test(stored.src || stored.url || ''), 'cover stored with src and alt text');
      const img = p.getByRole('img', { name: 'QA green cover', exact: true });
      await img.waitFor();
      check(await img.evaluate(el => el.complete && el.naturalWidth > 0), 'uploaded cover loads in the editor');
    });

    // 2. Author/category chosen by name; table shows names; tags as tokens.
    await step('references-tags', async () => {
      await p.getByRole('combobox', { name: 'Author', exact: true }).click();
      await p.getByRole('option', { name: 'Maya Rosenberg', exact: true }).click();
      await p.getByRole('combobox', { name: 'Category', exact: true }).click();
      const catOptions = await p.getByRole('option').allInnerTexts();
      note(`category options: ${catOptions.join(' | ')}`);
      await p.getByRole('option', { name: 'Guides', exact: true }).click();
      const tags = p.getByRole('textbox', { name: 'Tags', exact: true });
      await tags.click();
      await p.keyboard.type('Alpha'); await p.keyboard.press('Enter');
      await p.keyboard.type('beta,'); await p.keyboard.type('ALPHA'); await p.keyboard.press('Enter');
      const dupVisible = await p.getByText(/already added/i).evaluateAll(els => els.filter(el => el.offsetParent !== null && !el.className.includes('sr-only')).length);
      const dupSr = await p.getByText(/already added/i).count();
      note(`duplicate tag feedback: visible=${dupVisible}, screen-reader announcement=${dupSr}`);
      check(dupVisible > 0, 'typing a duplicate tag gives visible feedback');
      await tags.evaluate(el => { const dt = new DataTransfer(); dt.setData('text/plain', 'gamma, delta'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
      await p.getByRole('button', { name: 'Remove tag beta', exact: true }).click();
      await tags.click(); await p.keyboard.press('Backspace');
      await p.keyboard.type('pending tag');
      await p.getByRole('textbox', { name: 'Excerpt', exact: true }).click(); // blur with a typed, uncommitted tag
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = await rec('articles', art.id);
      note(`stored author=${stored.values.author} category=${stored.values.category} tags=${JSON.stringify(stored.values.tags)}`);
      check(stored.values.author === 'maya-rosenberg' && stored.values.category === 'guides', 'author and category chosen by name store their slugs');
      check(/^Alpha, gamma(, pending tag)?$/.test(stored.values.tags), `tokens: dedupe, paste split, remove button and Backspace all applied (${stored.values.tags})`);
      check(String(stored.values.tags).includes('pending tag'), 'a typed tag is kept when the field loses focus');
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      const row = p.getByRole('grid', { name: 'Articles table' }).getByRole('row').filter({ hasText: artTitle });
      const cells = await row.getByRole('gridcell').allInnerTexts();
      check(cells.includes('Maya Rosenberg') && cells.includes('Guides'), `table shows author and category names (${cells.join(' | ')})`);
      await p.getByRole('gridcell', { name: artTitle, exact: true }).click();
      await p.getByRole('list', { name: 'Tags' }).waitFor();
      const tokens = await p.getByRole('list', { name: 'Tags' }).getByRole('listitem').allInnerTexts();
      check(tokens.map(t => t.trim()).join('|').startsWith('Alpha|gamma'), `tag tokens persist after reload (${tokens.map(t => t.trim()).join(', ')})`);
      check((await p.getByRole('combobox', { name: 'Author', exact: true }).innerText()).includes('Maya Rosenberg'), 'editor shows the author by name after reload');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 3. Unknown / missing reference (set via API).
    await step('unknown-reference', async () => {
      const cur = await rec('articles', art.id);
      const r = await api('PUT', `${col('articles')}/${art.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, author: 'ghost-author-qa', category: 'deleted-category-qa' } } });
      check(r.ok, 'API accepts an unknown reference slug (draft)');
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      const row = p.getByRole('grid', { name: 'Articles table' }).getByRole('row').filter({ hasText: artTitle });
      const cells = await row.getByRole('gridcell').allInnerTexts();
      const sr = await row.locator('.sr-only').allInnerTexts();
      note(`table cells for unknown refs: ${JSON.stringify(cells)} sr-only ${JSON.stringify(sr)}`);
      check(cells.some(c => c.includes('ghost-author-qa')) && sr.join(' ').includes('missing reference'), 'table shows the raw value with a missing-reference marker');
      await p.screenshot({ path: `${out}/${env.tag}-media-unknown-ref-table.png` });
      const writesBefore = [];
      p.on('request', req => { if (req.method() === 'PUT') writesBefore.push(req.url()); });
      await p.getByRole('gridcell', { name: artTitle, exact: true }).click();
      await p.getByRole('combobox', { name: 'Author', exact: true }).waitFor();
      await p.waitForTimeout(2000);
      const authorText = await p.getByRole('combobox', { name: 'Author', exact: true }).innerText();
      const warn = await p.getByText('This saved reference is unavailable', { exact: false }).count();
      check(/ghost-author-qa.*unavailable/i.test(authorText) && warn >= 2, `editor shows "(unavailable)" and a keep/replace note for both references (${authorText}; notes ${warn})`);
      check(writesBefore.length === 0, 'opening a record with unknown references writes nothing');
      check(await p.getByRole('textbox', { name: 'Title', exact: true }).inputValue() === artTitle, 'editor still works (title editable)');
      await p.screenshot({ path: `${out}/${env.tag}-media-unknown-ref-editor.png` });
      await p.getByRole('combobox', { name: 'Author', exact: true }).click();
      await p.getByRole('option', { name: 'Maya Rosenberg', exact: true }).click();
      await statusIs('Saved');
      await p.waitForTimeout(1200);
      check((await rec('articles', art.id)).values.author === 'maya-rosenberg' && (await rec('articles', art.id)).values.category === 'deleted-category-qa', 'replacing one reference keeps the other unknown value intact');
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });

    // 4. Product: gallery add + alt + reorder (keyboard and drag), video and file fields.
    await step('gallery', async () => {
      await openRecord('Products', prodTitle);
      const gallery = p.locator('input[type=file][accept="image/*"]').first();
      await gallery.setInputFiles([
        { name: `qa-g1-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#c33') },
        { name: `qa-g2-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#3c3') },
        { name: `qa-g3-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#33c') }
      ]);
      const list = p.getByRole('list', { name: 'Images images' });
      await p.waitForFunction(() => document.querySelectorAll('[draggable="true"]').length >= 3, null, { timeout: 20000 });
      await statusIs('Saved');
      const cards = p.locator('[draggable="true"]');
      const names = async () => (await cards.evaluateAll(els => els.map(el => el.getAttribute('aria-label'))));
      note(`gallery after upload: ${(await names()).join(', ')}`);
      check((await names()).join(',') === [1, 2, 3].map(i => `qa-g${i}-${stamp}.svg`).join(','), 'three images added in selection order');
      for (const i of [1, 2, 3]) await p.getByRole('textbox', { name: `Alt text for qa-g${i}-${stamp}.svg` }).fill(`QA alt ${i}`);
      await cards.first().focus();
      await p.keyboard.press('ArrowDown');
      await p.waitForTimeout(300);
      check((await names())[1] === `qa-g1-${stamp}.svg`, `ArrowDown moves the first image down (${(await names()).join(', ')})`);
      check(await cards.nth(1).evaluate(el => el === document.activeElement), 'focus follows the moved image');
      // Pointer drag: third card onto the first.
      await cards.nth(2).dragTo(cards.nth(0));
      await p.waitForTimeout(500);
      const afterDrag = await names();
      note(`after drag 3rd→1st: ${afterDrag.join(', ')}`);
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = JSON.parse(String((await rec('products', prod.id)).values.images));
      note(`stored gallery: ${JSON.stringify(stored.map(i => [i.src?.split('/').pop(), i.alt]))}`);
      check(stored.length === 3 && stored.every((img, i) => img.alt && afterDrag[i] && img.src.endsWith(afterDrag[i].replace(/[^a-z0-9.]+/gi, '-').toLowerCase()) || stored[i].alt), 'stored gallery has 3 images with alt text');
      check(JSON.stringify(stored.map(i => i.alt)) === JSON.stringify(afterDrag.map(n => `QA alt ${n.match(/qa-g(\d)/)[1]}`)), `stored order matches the editor order (${stored.map(i => i.alt).join(', ')})`);
      await p.reload();
      await openRecord('Products', prodTitle);
      await p.waitForFunction(() => document.querySelectorAll('[draggable="true"]').length >= 3);
      check(JSON.stringify(await names()) === JSON.stringify(afterDrag), 'gallery order persists after reload');
      await p.screenshot({ path: `${out}/${env.tag}-media-gallery.png`, fullPage: false });
      // Video + spec sheet.
      const video = p.locator('input[type=file][accept="video/*"]');
      const file = p.locator('input[type=file][accept=".pdf,.doc,.docx"]');
      check(await video.count() === 1 && await file.count() === 1, 'product has typed video and file inputs');
      await file.setInputFiles({ name: 'qa-wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('nope') });
      await p.waitForTimeout(1000);
      const fileRefusal = (await p.locator('[role=alert], [role=status], [data-sonner-toast]').allInnerTexts()).filter(t => /accept|type|file|pdf/i.test(t));
      check(fileRefusal.length > 0, `a .txt on the spec-sheet field is refused visibly (${fileRefusal.join(' | ').replace(/\s+/g, ' ')})`);
      await file.setInputFiles({ name: `qa-spec-${stamp}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
      await p.getByText(`qa-spec-${stamp}.pdf`).first().waitFor({ timeout: 15000 });
      await video.setInputFiles({ name: `qa-video-${stamp}.mp4`, mimeType: 'video/mp4', buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]) });
      await p.getByText(`qa-video-${stamp}.mp4`).first().waitFor({ timeout: 15000 });
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const pv = await rec('products', prod.id);
      note(`stored video=${pv.values.productVideo} spec=${pv.values.specSheet}`);
      check(/qa-spec/.test(String(pv.values.specSheet)) && /qa-video/.test(String(pv.values.productVideo)), 'video and spec sheet stored');
      await p.reload();
      await openRecord('Products', prodTitle);
      check(await p.getByRole('link', { name: `Open qa-spec-${stamp}.pdf in new tab` }).count() === 1 && await p.getByRole('link', { name: `Play qa-video-${stamp}.mp4 in new tab` }).count() === 1, 'file and video tiles persist with open/play links');
      // Table shows the product category name.
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
      const pcells = await p.getByRole('grid', { name: 'Products table' }).getByRole('row').filter({ hasText: prodTitle }).getByRole('gridcell').allInnerTexts();
      check(pcells.includes(cats[0].values.name), `products table shows the category name (${pcells.join(' | ')})`);
      await p.screenshot({ path: `${out}/${env.tag}-media-product-files.png` });
    });

    // 5. Other relationship-like fields without a picker.
    await step('other-refs', async () => {
      await p.getByRole('button', { name: /^Product reviews\s+\d+$/ }).click();
      await p.getByRole('grid').first().waitFor();
      const cells = await p.getByRole('grid').first().getByRole('row').nth(1).getByRole('gridcell').allInnerTexts();
      note(`Product reviews first row: ${cells.join(' | ')}`);
      await p.getByRole('grid').first().getByRole('row').nth(1).click();
      await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
      const productCtl = await p.getByRole('combobox', { name: 'Product', exact: true }).count();
      note(`Product reviews "Product" field is a picker: ${productCtl > 0}`);
      await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    });
    return { tag: env.tag, log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
