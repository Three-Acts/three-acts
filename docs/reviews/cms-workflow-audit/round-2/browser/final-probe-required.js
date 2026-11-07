// Final functional review probe (see functional-review-final.md). Run with page.cmsAuditEnv = { cms, api, out }.
async page => {
  const env = page.cmsAuditEnv;
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  let headers, id;
  const base = `${env.api}/api/cms/collections/articles/records`;
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-final@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const title = `QA final required ${Date.now()}`;
    id = (await (await p.request.post(base, { headers, data: { values: { title, slug: title.toLowerCase().replace(/\W+/g, '-') } } })).json()).data.id;
    await p.reload();
    await p.getByRole('gridcell', { name: title, exact: true }).click();
    await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    await p.getByRole('button', { name: 'Queue to publish', exact: true }).first().click();
    const alert = p.getByRole('alert').filter({ hasText: "Can't queue" });
    await alert.waitFor();
    log.push('banner: ' + JSON.stringify(await alert.innerText()));
    log.push('inline: ' + JSON.stringify(await p.locator('[data-field-error]').allInnerTexts()));
    log.push('aria-invalid: ' + JSON.stringify(await p.locator('[aria-invalid="true"]').evaluateAll(els => els.map(e => `${e.tagName}#${e.id} ${e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || ''} role=${e.getAttribute('role') || ''}`))));
    const author = p.getByRole('combobox', { name: 'Author', exact: true });
    log.push('author combobox aria-invalid=' + await author.getAttribute('aria-invalid') + ' describedby=' + await author.getAttribute('aria-describedby'));
    const desc = await author.evaluate(el => (el.getAttribute('aria-describedby') || '').split(' ').map(i => document.getElementById(i)?.textContent).join(' | '));
    log.push('author description: ' + JSON.stringify(desc));
    await author.scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${env.out}/final-authoring-required-author.png` });
    // Show field cycles?
    await alert.getByRole('button', { name: 'Show field', exact: true }).click();
    await p.waitForTimeout(400);
    log.push('Show field → focus ' + await p.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.textContent.trim().slice(0, 40)}`; }));
    // Fill everything else via UI-ish? Only check that Author inline clears after choosing.
    await author.click();
    await p.getByRole('option', { name: 'Maya Rosenberg', exact: true }).click();
    await p.waitForTimeout(400);
    log.push('after choosing author inline: ' + JSON.stringify(await p.locator('[data-field-error]').allInnerTexts()));
    return { log };
  } finally {
    if (id) await p.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
