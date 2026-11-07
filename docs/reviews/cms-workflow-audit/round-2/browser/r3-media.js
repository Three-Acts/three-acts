// Round-3 functional review (copied from final-media.js, fixtures renamed; N5 announcement checks added), area 3.
// Fixtures: a "QA r3 media" article, product, product review and testimonial
// (API-created, deleted at the end). No publish or deploy request.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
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
    const search = p.getByRole('searchbox', { name: 'Search records', exact: true });
    if (await search.isVisible().catch(() => false)) { await search.fill(name); await p.waitForTimeout(300); }
    await p.getByRole('gridcell', { name, exact: true }).click();
    await p.getByRole('button', { name: 'Back to table', exact: true }).waitFor();
    await p.waitForTimeout(500);
  };
  const back = async () => { await p.getByRole('button', { name: 'Back to table', exact: true }).click(); await p.getByRole('grid').first().waitFor(); const s = p.getByRole('searchbox', { name: 'Search records', exact: true }); if (await s.isVisible().catch(() => false)) await s.fill(''); };
  // The refusal is a plain paragraph (image-controls.tsx:14, asset-tile.tsx:148), so search visible text.
  const announced = async (input) => p.evaluate(el => { const alerts = [...document.querySelectorAll('[role=alert]')].filter(a => /isn.t accepted/i.test(a.textContent)); const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean); const browse = el.closest('section, [data-field], div')?.querySelectorAll('[aria-describedby]') || []; const linked = ids.some(id => document.getElementById(id) && /isn.t accepted/i.test(document.getElementById(id).textContent)) || [...browse].some(b => b.getAttribute('aria-describedby').split(/\s+/).some(id => /isn.t accepted/i.test(document.getElementById(id)?.textContent || ''))); return { alerts: alerts.length, linked }; }, await input.elementHandle());
  const messages = async re => p.evaluate(src => { const re = new RegExp(src, 'i'); const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (re.test(n.textContent) && n.parentElement.offsetParent !== null) out.push(n.textContent.trim()); return out; }, re.source);
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const artTitle = `QA r3 media article ${stamp}`;
    const art = (await api('POST', col('articles'), { values: { title: artTitle, slug: `qa-r3-media-${stamp}`, excerpt: 'QA media.', body: 'Body.' } })).data;
    created.push(['articles', art.id]);
    const pcats = (await api('GET', `${col('product-categories')}?limit=100`)).data.records;
    const products = (await api('GET', `${col('products')}?limit=200`)).data.records;
    const prodTitle = `QA r3 media product ${stamp}`;
    const prod = (await api('POST', col('products'), { values: { title: prodTitle, slug: `qa-r3-media-product-${stamp}`, sku: `QA-R3M-${stamp}`, category: pcats[0].values.slug, price: 10, currency: 'ZAR', availability: 'in_stock', shortDescription: 'QA product.' } })).data;
    created.push(['products', prod.id]);
    await p.reload();
    await p.getByRole('grid').first().waitFor();

    // 1. Cover: wrong type refused, upload + alt text, loads.
    await step('cover', async () => {
      await openRecord('Articles', artTitle);
      const cover = p.locator('input[type=file][accept="image/*"]').first();
      await cover.setInputFiles({ name: 'qa-not-an-image.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
      await p.waitForTimeout(1200);
      const refusal = await messages(/isn.t accepted/);
      check(refusal.length > 0, `a PDF on the image field is refused visibly (${refusal.join(' | ')})`);
      const an1 = await announced(cover); check(an1.alerts >= 1 && an1.linked, `N5: image refusal is role=alert and linked by aria-describedby (${JSON.stringify(an1)})`);
      check(!(await rec('articles', art.id)).values.coverImage, 'refused file stored nothing');
      await cover.setInputFiles({ name: `qa-cover-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg('#2a6') });
      const alt = p.getByRole('textbox', { name: `Alt text for qa-cover-${stamp}.svg` });
      await alt.waitFor({ timeout: 15000 });
      await alt.fill('QA r3 green cover');
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = JSON.parse(String((await rec('articles', art.id)).values.coverImage));
      check(stored.alt === 'QA r3 green cover' && /\/api\/uploads\//.test(stored.src || ''), `cover stored with src and alt (${JSON.stringify(stored).slice(0, 160)})`);
      const img = p.getByRole('img', { name: 'QA r3 green cover', exact: true });
      await img.waitFor();
      check(await img.evaluate(el => el.complete && el.naturalWidth > 0), 'uploaded cover loads in the editor');
    });

    // 2. Author/category by name; tags as tokens with visible duplicate feedback.
    await step('references-tags', async () => {
      await p.getByRole('combobox', { name: 'Author', exact: true }).click();
      await p.getByRole('option', { name: 'Maya Rosenberg', exact: true }).click();
      await p.getByRole('combobox', { name: 'Category', exact: true }).click();
      await p.getByRole('option', { name: 'Guides', exact: true }).click();
      const tags = p.getByRole('textbox', { name: 'Tags', exact: true });
      await tags.click();
      await p.keyboard.type('Alpha'); await p.keyboard.press('Enter');
      await p.keyboard.type('beta,');
      await p.keyboard.type('ALPHA'); await p.keyboard.press('Enter');
      await p.waitForTimeout(150);
      const dup = await p.getByText(/already added/i).evaluateAll(els => els.filter(el => el.offsetParent !== null && getComputedStyle(el).clip !== 'rect(0px, 0px, 0px, 0px)' && !el.className.includes('sr-only')).map(el => el.textContent.trim()));
      check(dup.length > 0, `a duplicate tag shows visible feedback (${dup.join(' | ')})`);
      await p.screenshot({ path: `${out}/${env.tag}-media-tag-duplicate.png` });
      await tags.evaluate(el => { const dt = new DataTransfer(); dt.setData('text/plain', 'gamma, delta'); el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
      await p.getByRole('button', { name: 'Remove tag beta', exact: true }).click();
      await tags.click(); await p.keyboard.press('Backspace');
      await p.keyboard.type('pending tag');
      await p.getByRole('textbox', { name: 'Excerpt', exact: true }).click();
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = await rec('articles', art.id);
      note(`stored author=${stored.values.author} category=${stored.values.category} tags=${JSON.stringify(stored.values.tags)}`);
      check(stored.values.author === 'maya-rosenberg' && stored.values.category === 'guides', 'author and category chosen by name store their slugs');
      check(stored.values.tags === 'Alpha, gamma, pending tag', `tokens: dedupe, paste split, remove button, Backspace and blur commit (${stored.values.tags})`);
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await s.fill(artTitle); await p.waitForTimeout(300);
      const cells = await p.getByRole('grid', { name: 'Articles table' }).getByRole('row').filter({ hasText: artTitle }).getByRole('gridcell').allInnerTexts();
      check(cells.includes('Maya Rosenberg') && cells.includes('Guides'), `table shows author and category names (${cells.join(' | ')})`);
      await p.getByRole('gridcell', { name: artTitle, exact: true }).click();
      await p.getByRole('list', { name: 'Tags' }).waitFor();
      const tokens = (await p.getByRole('list', { name: 'Tags' }).getByRole('listitem').allInnerTexts()).map(t => t.trim());
      check(tokens.join('|') === 'Alpha|gamma|pending tag', `tag tokens persist after reload (${tokens.join(', ')})`);
      await back();
    });

    // 3. Unknown references (set via API): table marker, editor note, replace by pointer and keyboard.
    await step('unknown-reference', async () => {
      const cur = await rec('articles', art.id);
      const r = await api('PUT', `${col('articles')}/${art.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, values: { ...cur.values, author: 'ghost-author-qa-r3', category: 'deleted-category-qa-r3' } } });
      check(r.ok, 'API accepts unknown reference slugs');
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await s.fill(artTitle); await p.waitForTimeout(300);
      const row = p.getByRole('grid', { name: 'Articles table' }).getByRole('row').filter({ hasText: artTitle });
      const rowText = await row.innerText();
      const sr = await row.locator('.sr-only').allInnerTexts();
      note(`table row with unknown refs: ${JSON.stringify(rowText.replace(/\s+/g, ' '))}; sr ${JSON.stringify(sr)}`);
      check(rowText.includes('ghost-author-qa-r3') && sr.join(' ').includes('missing reference'), 'table shows the raw value with a missing-reference marker');
      const puts = [];
      p.on('request', req => { if (req.method() === 'PUT') puts.push(req.url()); });
      await p.getByRole('gridcell', { name: artTitle, exact: true }).click();
      const author = p.getByRole('combobox', { name: 'Author', exact: true });
      await author.waitFor();
      await p.waitForTimeout(2000);
      check(/ghost-author-qa-r3.*unavailable/i.test(await author.innerText()) && await p.getByText('This saved reference is unavailable', { exact: false }).count() >= 2, 'editor shows "(unavailable)" and a note for both references');
      check(puts.length === 0, 'opening a record with unknown references writes nothing');
      await p.screenshot({ path: `${out}/${env.tag}-media-unknown-ref-editor.png` });
      await author.click();
      await p.getByRole('option', { name: 'Maya Rosenberg', exact: true }).click();
      await statusIs('Saved');
      await p.waitForTimeout(1200);
      let st = await rec('articles', art.id);
      check(st.values.author === 'maya-rosenberg' && st.values.category === 'deleted-category-qa-r3', `pointer replacement stores the chosen author and keeps the other unknown value (${st.values.author}, ${st.values.category})`);
      const category = p.getByRole('combobox', { name: 'Category', exact: true });
      await category.focus();
      await p.keyboard.press('Enter');
      await p.getByRole('option', { name: 'Guides', exact: true }).waitFor();
      await p.getByRole('option', { name: 'Guides', exact: true }).focus();
      await p.keyboard.press('Enter');
      await statusIs('Saved');
      await p.waitForTimeout(1200);
      st = await rec('articles', art.id);
      check(st.values.category === 'guides' && (await category.innerText()).includes('Guides'), `keyboard replacement of the unknown category stores it (${st.values.category})`);
      await back();
    });

    // 4. Product gallery: add, alt, keyboard + drag reorder, persistence; file + video, wrong types.
    await step('gallery', async () => {
      await openRecord('Products', prodTitle);
      const gallery = p.locator('input[type=file][accept="image/*"]').first();
      await gallery.setInputFiles([1, 2, 3].map(i => ({ name: `qa-fg${i}-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: svg(['#c33', '#3c3', '#33c'][i - 1]) })));
      await p.waitForFunction(() => document.querySelectorAll('[draggable="true"]').length >= 3, null, { timeout: 20000 });
      await statusIs('Saved');
      const cards = p.locator('[draggable="true"]');
      const names = async () => cards.evaluateAll(els => els.map(el => el.getAttribute('aria-label').replace(/^Image \d+ of \d+: /, '')));
      check((await names()).join(',') === [1, 2, 3].map(i => `qa-fg${i}-${stamp}.svg`).join(','), 'three images added in selection order');
      for (const i of [1, 2, 3]) await p.getByRole('textbox', { name: `Alt text for qa-fg${i}-${stamp}.svg` }).fill(`QA alt ${i}`);
      await cards.first().focus();
      await p.keyboard.press('ArrowDown');
      await p.waitForTimeout(300);
      check((await names())[1] === `qa-fg1-${stamp}.svg` && await cards.nth(1).evaluate(el => el === document.activeElement), `ArrowDown moves the first image down and focus follows (${(await names()).join(', ')})`);
      await cards.nth(2).dragTo(cards.nth(0));
      await p.waitForTimeout(500);
      const afterDrag = await names();
      note(`after drag 3rd→1st: ${afterDrag.join(', ')}`);
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const stored = JSON.parse(String((await rec('products', prod.id)).values.images));
      check(JSON.stringify(stored.map(i => i.alt)) === JSON.stringify(afterDrag.map(n => `QA alt ${n.match(/qa-fg(\d)/)[1]}`)), `stored order and alt text match the editor (${stored.map(i => i.alt).join(', ')})`);
      await p.reload();
      await openRecord('Products', prodTitle);
      await p.waitForFunction(() => document.querySelectorAll('[draggable="true"]').length >= 3);
      check(JSON.stringify(await names()) === JSON.stringify(afterDrag), 'gallery order persists after reload');
      await p.screenshot({ path: `${out}/${env.tag}-media-gallery.png` });
      const video = p.locator('input[type=file][accept="video/*"]');
      const file = p.locator('input[type=file][accept=".pdf,.doc,.docx"]');
      check(await video.count() === 1 && await file.count() === 1, 'product has typed video and file inputs');
      await file.setInputFiles({ name: 'qa-wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('nope') });
      await p.waitForTimeout(1000);
      const fileRefusal = await messages(/isn.t accepted/);
      check(fileRefusal.length > 0, `a .txt on the spec-sheet field is refused visibly (${fileRefusal.join(' | ')})`);
      const an2 = await announced(file); check(an2.alerts >= 1 && an2.linked, `N5: file refusal is role=alert and linked (${JSON.stringify(an2)})`);
      await video.setInputFiles({ name: 'qa-wrong-video.png', mimeType: 'image/png', buffer: Buffer.from([137, 80, 78, 71]) });
      await p.waitForTimeout(1000);
      const videoRefusal = await messages(/isn.t accepted/);
      check(videoRefusal.length > 0, `a PNG on the video field is refused visibly (${videoRefusal.join(' | ')})`);
      const an3 = await announced(video); check(an3.alerts >= 1 && an3.linked, `N5: video refusal is role=alert and linked (${JSON.stringify(an3)})`);
      check(!(await rec('products', prod.id)).values.specSheet && !(await rec('products', prod.id)).values.productVideo, 'refused files stored nothing');
      await file.setInputFiles({ name: `qa-spec-${stamp}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
      await p.getByText(`qa-spec-${stamp}.pdf`).first().waitFor({ timeout: 15000 });
      await video.setInputFiles({ name: `qa-video-${stamp}.mp4`, mimeType: 'video/mp4', buffer: Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50]) });
      await p.getByText(`qa-video-${stamp}.mp4`).first().waitFor({ timeout: 15000 });
      await statusIs('Saved');
      await p.waitForTimeout(1500);
      const pv = await rec('products', prod.id);
      check(/qa-spec/.test(String(pv.values.specSheet)) && /qa-video/.test(String(pv.values.productVideo)), 'video and spec sheet stored as typed values');
      await p.reload();
      await openRecord('Products', prodTitle);
      check(await p.getByRole('link', { name: `Open qa-spec-${stamp}.pdf in new tab` }).count() === 1 && await p.getByRole('link', { name: `Play qa-video-${stamp}.mp4 in new tab` }).count() === 1, 'file and video tiles persist with open/play links');
      await back();
    });

    // 5. Product picker on product reviews (explicit save) and testimonials (autosave).
    await step('product-picker', async () => {
      const target = products.find(r => r.publishStatus === 'published');
      const rvTitle = `QA r3 review ${stamp}`;
      const rv = (await api('POST', col('product-reviews'), { values: { title: rvTitle, product: products[1].values.slug, customerName: 'QA r3', rating: '5' } })).data;
      created.push(['product-reviews', rv.id]);
      const tmName = `QA r3 testimonial ${stamp}`;
      const tm = (await api('POST', col('testimonials'), { values: { customerName: tmName, quote: 'QA r3 quote.' } })).data;
      created.push(['testimonials', tm.id]);
      await p.reload();
      await p.getByRole('grid').first().waitFor();
      await openRecord('Product reviews', rvTitle);
      const picker = p.getByRole('combobox', { name: 'Product', exact: true });
      check(await picker.count() === 1, 'Product reviews: Product is a picker');
      check((await picker.innerText()).includes(products[1].values.title), `the picker shows the product by name (${(await picker.innerText()).trim()})`);
      await picker.click();
      await p.getByRole('option', { name: target.values.title, exact: true }).click();
      const save = p.getByRole('button', { name: 'Save', exact: true });
      if (await save.count()) await p.keyboard.press('ControlOrMeta+s');
      await statusIs('Saved');
      await p.waitForTimeout(800);
      check((await rec('product-reviews', rv.id)).values.product === target.values.slug, `choosing a product by name stores its slug (${(await rec('product-reviews', rv.id)).values.product})`);
      await back();
      const s = p.getByRole('searchbox', { name: 'Search records', exact: true });
      await s.fill(rvTitle); await p.waitForTimeout(300);
      const rcells = await p.getByRole('grid').first().getByRole('row').filter({ hasText: rvTitle }).getByRole('gridcell').allInnerTexts();
      check(rcells.includes(target.values.title), `product reviews table shows the product name (${rcells.join(' | ')})`);
      await s.fill('');
      await openRecord('Testimonials', tmName);
      const tpicker = p.getByRole('combobox', { name: 'Product', exact: true });
      check(await tpicker.count() === 1, 'Testimonials: Product is a picker');
      await tpicker.click();
      await p.getByRole('option', { name: target.values.title, exact: true }).click();
      await statusIs('Saved');
      await p.waitForTimeout(800);
      check((await rec('testimonials', tm.id)).values.product === target.values.slug, 'testimonial product stored by slug');
      await back();
    });
    return { log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
