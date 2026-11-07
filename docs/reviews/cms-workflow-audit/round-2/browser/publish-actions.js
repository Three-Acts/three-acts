// Round-2 contextual publish actions + revert-to-live (slice D), REST/file backend.
// - not_published → one primary "Queue to publish", no menu
// - queued → no primary, menu: Move back to draft (+ Unpublish when live)
// - published & clean → no primary ("Live site is up to date"), menu: Unpublish
// - published → edit → autosaved draft: "Draft changes — live site unchanged",
//   the public API still serves the live values, Queue to publish + Unpublish
// - Revert to live version (confirm) restores every field — text, image JSON,
//   gallery, video/file JSON, numbers, booleans, rich text — and the status
//   returns to published.
// Uses a fixture article (deleted afterwards) and two seeded published records
// whose values are restored exactly by the revert under test (verified).
// No deploy or publish request is made.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'publish-actions@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const statusIs = label => page.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout: 10000 });
  const header = () => page.locator('header').filter({ has: page.getByRole('button', { name: 'Back to table', exact: true }) });
  // The API's own comparison: missing, null and "" are the same empty value.
  const sameValues = (a, b) => Object.keys({ ...a, ...b }).every(key => (a[key] ?? '') === (b[key] ?? ''));
  const sameAsLive = record => sameValues(record.values, record.liveValues || {});
  const menuItems = async () => {
    await page.getByRole('button', { name: 'More publish options', exact: true }).click();
    await page.getByRole('menuitem').first().waitFor();
    const items = await page.getByRole('menuitem').allTextContents();
    await page.keyboard.press('Escape');
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    return items;
  };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const writes = [];
  page.on('request', request => { if (/\/api\/(cms\/publish|deploy)/.test(request.url())) writes.push(request.url()); });
  const articles = `${env.api}/api/cms/collections/articles/records`;
  const products = `${env.api}/api/cms/collections/products/records`;
  let headers;
  const createdIds = [];
  try {
    await page.goto(`${env.cms}/`);
    // The dev server boots slower than the built preview: wait for the login form or the workspace.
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
    const list = async url => (await (await page.request.get(url, { headers })).json()).data.records;
    const get = async (url, id) => (await (await page.request.get(`${url}/${id}`, { headers })).json()).data;

    // Fixture: a complete article copied from a published one, so queueing passes validation.
    const seedArticles = await list(articles);
    const template = seedArticles.find(record => record.publishStatus === 'published' && record.values.coverImage);
    const title = `Actions fixture ${Date.now()}`;
    const created = await (await page.request.post(articles, { headers, data: { values: { ...template.values, title, slug: `actions-fixture-${Date.now()}` } } })).json();
    if (!created.ok) throw new Error(JSON.stringify(created));
    createdIds.push(created.data.id);
    await page.reload();

    // not_published: a single primary action, no menu.
    await page.getByRole('gridcell', { name: title, exact: true }).click();
    await page.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    check(await header().getByRole('button', { name: 'Queue to publish', exact: true }).count() === 1, 'not published: primary is Queue to publish');
    check(await page.getByRole('button', { name: 'More publish options', exact: true }).count() === 0, 'not published: no menu (nothing else applies)');
    check(await page.getByText('Not on the live site', { exact: true }).count() === 1, 'not published: states it is not on the live site');
    await page.screenshot({ path: `${env.out}/${env.tag}-actions-not-published.png` });

    // queued: no primary, menu offers Move back to draft only (no live version).
    await header().getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await page.getByText('Queued — goes live at the next publish', { exact: true }).waitFor();
    check(await header().getByRole('button', { name: 'Queue to publish', exact: true }).count() === 0, 'queued: no Queue to publish (it would do nothing)');
    const queuedItems = await menuItems();
    check(JSON.stringify(queuedItems) === JSON.stringify(['Move to draft']), `queued: menu offers Move back to draft (${queuedItems})`);
    check((await get(articles, created.data.id)).publishStatus === 'queued_to_publish', 'queued on the server');
    await page.screenshot({ path: `${env.out}/${env.tag}-actions-queued.png` });
    await page.getByRole('button', { name: 'More publish options', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Move to draft', exact: true }).click();
    await header().getByRole('button', { name: 'Queue to publish', exact: true }).waitFor();
    check((await get(articles, created.data.id)).publishStatus === 'draft', 'Move back to draft returns it to draft');

    // published & clean: quiet, Unpublish in the menu.
    const target = seedArticles.find(record => record.publishStatus === 'published' && record.liveValues && record.values.title === 'Getting the most out of Field')
      ?? seedArticles.find(record => record.publishStatus === 'published' && record.liveValues && sameAsLive(record));
    const original = await get(articles, target.id);
    await page.getByRole('button', { name: target.values.title, exact: true }).click();
    await page.waitForFunction(text => [...document.querySelectorAll('input')].some(el => el.value === text), target.values.title);
    check(await header().getByRole('button', { name: 'Queue to publish', exact: true }).count() === 0, 'published & clean: no publish primary');
    check(await page.getByText('Live site is up to date', { exact: true }).count() === 1, 'published & clean: quiet live state');
    check(JSON.stringify(await menuItems()) === JSON.stringify(['Unpublish']), 'published & clean: Unpublish lives in the menu');
    await page.screenshot({ path: `${env.out}/${env.tag}-actions-published.png` });

    // edit → autosaved draft; live site unchanged.
    const excerpt = page.getByRole('textbox', { name: 'Excerpt', exact: true });
    await excerpt.click(); await excerpt.press('End'); await excerpt.pressSequentially(' (draft edit)', { delay: 30 });
    const alt = page.getByRole('textbox', { name: 'Cover image', exact: true });
    if (await alt.count()) await alt.fill('Draft alt text');
    await statusIs('Saved');
    await page.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
    const drafted = await get(articles, target.id);
    check(drafted.publishStatus === 'draft' && !sameAsLive(drafted), 'autosaved edit makes it a draft on the server');
    const publicRecord = (await (await page.request.get(`${env.api}/api/content/collections/articles/records`)).json()).data.records.find(record => record.id === target.id);
    check(publicRecord && publicRecord.values.excerpt === original.liveValues.excerpt, 'public content API still serves the live excerpt');
    check(await header().getByRole('button', { name: 'Queue to publish', exact: true }).count() === 1, 'draft with a live version: primary Queue to publish');
    check(JSON.stringify(await menuItems()) === JSON.stringify(['Unpublish']), 'draft with a live version: Unpublish in the menu');
    await page.screenshot({ path: `${env.out}/${env.tag}-actions-draft-live-unchanged.png` });

    // Revert to live version (confirm) → values equal live, status published.
    await page.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    check(!sameAsLive(await get(articles, target.id)), 'cancelled revert changes nothing');
    await page.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    await page.getByText('Live site is up to date', { exact: true }).waitFor();
    const reverted = await get(articles, target.id);
    check(reverted.publishStatus === 'published' && sameAsLive(reverted), 'revert restores every article field and returns to published');
    check(sameValues(reverted.values, original.values), 'seeded article values are back exactly as before the test');
    check(await excerpt.inputValue() === String(original.liveValues.excerpt), 'editor shows the live text after revert');

    // Gallery / video / file JSON / numbers / boolean / rich text: drafted through the API, reverted in the UI.
    const product = (await list(products)).find(record => record.publishStatus === 'published' && record.liveValues && sameAsLive(record) && String(record.values.images || '').startsWith('['));
    const productBefore = await get(products, product.id);
    const images = JSON.parse(productBefore.values.images);
    const draftValues = {
      ...productBefore.values,
      images: JSON.stringify([...images].reverse().map((image, index) => ({ ...image, alt: `Reordered ${index}` }))),
      price: Number(productBefore.values.price || 0) + 1,
      featured: !productBefore.values.featured,
      description: `${productBefore.values.description || ''}\n\n**Draft-only** paragraph.`,
      specSheet: JSON.stringify({ src: '/api/uploads/draft-spec.pdf', fileName: 'draft-spec.pdf', size: 10 }),
      productVideo: ''
    };
    const drafting = await (await page.request.put(`${products}/${product.id}`, { headers, data: { expectedModifiedAt: productBefore.modifiedAt, record: { ...productBefore, values: draftValues } } })).json();
    check(drafting.ok && drafting.data.publishStatus === 'draft', 'product drafted (gallery reordered, JSON/number/boolean/rich text changed)');
    await page.getByRole('button', { name: /^Products\s+\d+$/ }).click();
    await page.getByRole('gridcell', { name: product.values.title, exact: true }).click();
    await page.getByText('Draft changes — live site unchanged', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Revert to live version', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
    await page.getByText('Live site is up to date', { exact: true }).waitFor();
    const productAfter = await get(products, product.id);
    check(productAfter.publishStatus === 'published' && sameAsLive(productAfter), 'revert restores gallery, JSON, number, boolean and rich-text fields; status published');
    check(sameValues(productAfter.values, productBefore.values), 'seeded product values are back exactly as before the test');
    await page.screenshot({ path: `${env.out}/${env.tag}-actions-revert-product.png` });
    check(writes.length === 0, 'no publish or deploy request was made');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, revertedArticle: target.values.title, revertedProduct: product.values.title };
  } finally {
    for (const id of createdIds) if (headers) await page.request.delete(`${articles}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
