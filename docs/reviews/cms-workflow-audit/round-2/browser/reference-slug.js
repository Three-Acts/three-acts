// Final functional review N2 / N3 (client): records others point at.
// References are stored by slug, and the API refuses to move a slug in use.
// Fixtures (through the API, deleted afterwards): an author whose slug follows
// its name (never live), and an article whose author is that slug.
// 1. The author's slug field says the slug is in use, and the editor's Relations
//    section says "Used by 1 article." and names the article. (fa2f7f2 moved the
//    usage list off the slug field into Relations; the slug field keeps a lock,
//    read-only, and "This slug is in use. Manage its references in Relations below.")
// 2. Fixing a typo in the name no longer regenerates the slug.
// 3. Editing the slug by hand is refused inline on the slug field, naming the
//    article; restoring the slug clears it.
// 4. Delete says "Used by 1 article — their author will show as unavailable" (cancelled).
// 5. The article's name in the Relations note opens the article.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'reference-slug@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(`${message}\nafter:\n${results.join('\n')}`); results.push(`PASS ${message}`); };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  const authorsBase = `${env.api}/api/cms/collections/authors/records`;
  const articlesBase = `${env.api}/api/cms/collections/articles/records`;
  let headers;
  let author;
  let article;
  try {
    ({ headers } = await env.signIn(page, { email: env.email, password: env.password }));
    const stamp = Date.now();
    const name = `Ref slug authr ${stamp}`;
    const slug = `ref-slug-authr-${stamp}`;
    author = (await (await page.request.post(authorsBase, { headers, data: { values: { name, slug, bio: 'Fixture.' } } })).json()).data;
    article = (await (await page.request.post(articlesBase, { headers, data: { values: { title: `Ref slug article ${stamp}`, slug: `ref-slug-article-${stamp}`, author: slug } } })).json()).data;
    if (!author?.id || !article?.id) throw new Error('fixtures not created');
    const serverAuthor = async () => (await (await page.request.get(`${authorsBase}/${author.id}`, { headers })).json()).data;

    const grid = await env.openCollection(page, 'Authors');
    await grid.getByRole('gridcell', { name, exact: true }).click();
    const slugBox = page.getByRole('textbox', { name: 'Slug', exact: true });
    await slugBox.waitFor();
    const inUse = 'This slug is in use. Manage its references in Relations below.';
    await page.getByText(inUse, { exact: true }).waitFor({ timeout: 10000 });
    const relations = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Relations', exact: true, level: 3 }) });
    const note = page.locator('[data-reference-uses]');
    await note.waitFor({ timeout: 10000 });
    const noteText = await note.innerText();
    check(/^Used by 1 article\./.test(noteText) && noteText.includes(article.values.title) && await relations.locator('[data-reference-uses]').count() === 1, `the slug field says it is in use and Relations says who uses it ("${noteText.split('\n')[0]}")`);
    check(await page.getByText('Generated from the title — edit to override.').count() === 0, 'it no longer claims the slug follows the name');

    // 2. Fix the typo in the name: the slug stays.
    const nameBox = page.getByRole('textbox', { name: 'Name', exact: true });
    await nameBox.fill(`Ref slug author ${stamp}`);
    await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor({ timeout: 10000 });
    // "Saved" may still be the status from before the edit: wait for the new name to reach the server.
    let renamed = await serverAuthor();
    for (let attempt = 0; attempt < 40 && renamed.values.name !== `Ref slug author ${stamp}`; attempt++) {
      await page.waitForTimeout(250);
      renamed = await serverAuthor();
    }
    check(renamed.values.name === `Ref slug author ${stamp}` && await slugBox.inputValue() === slug && renamed.values.slug === slug, 'fixing the name keeps the slug the article points at');

    // Round 3: a referenced slug is visibly read-only before a refused save.
    // Keep the server-side refusal probe too: the UI lock is not data integrity.
    check(await slugBox.evaluate(el => el.readOnly), 'the referenced slug is read-only');
    const describedBy = await slugBox.getAttribute('aria-describedby');
    const description = await slugBox.evaluate(el => (el.getAttribute('aria-describedby') || '').split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' '));
    check(Boolean(describedBy) && description.includes(inUse), 'the usage warning is part of the slug accessible description');
    await slugBox.click();
    await page.keyboard.type('x');
    check(await slugBox.inputValue() === slug, 'typing cannot change a referenced slug');
    const savedAuthor = await serverAuthor();
    const refused = await page.request.put(`${authorsBase}/${author.id}`, { headers, data: {
      record: { ...savedAuthor, values: { ...savedAuthor.values, slug: `${slug}-x` } },
      expectedModifiedAt: savedAuthor.modifiedAt
    } });
    const refusal = await refused.json();
    check(refused.status() === 400 && refusal.error?.message.includes(article.values.title), 'direct API rename is refused and names the dependent article');
    check((await serverAuthor()).values.slug === slug, 'the stored slug did not move');
    await page.screenshot({ path: `${env.out}/${env.tag}-reference-slug-locked.png` });

    // 4. Delete warns about the article (cancelled).
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor();
    check(/Used by 1 article — their author will show as unavailable\./.test(await dialog.innerText()), 'Delete says the article will lose its author');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await dialog.waitFor({ state: 'detached' });

    // 5. Open the article from the note.
    await note.getByRole('button', { name: article.values.title, exact: true }).click();
    await page.waitForFunction(title => document.querySelector('[data-record-heading]')?.textContent?.trim() === title, article.values.title, { timeout: 10000 });
    check(true, 'the article opens from the note');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    if (headers && article?.id) await page.request.delete(`${articlesBase}/${article.id}`, { headers }).catch(() => {});
    if (headers && author?.id) await page.request.delete(`${authorsBase}/${author.id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
