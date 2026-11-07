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
    const title = `QA final filetype ${Date.now()}`;
    id = (await (await p.request.post(base, { headers, data: { values: { title, slug: title.toLowerCase().replace(/\W+/g, '-') } } })).json()).data.id;
    await p.reload();
    await p.getByRole('gridcell', { name: title, exact: true }).click();
    await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    const cover = p.locator('input[type=file][accept="image/*"]').first();
    await cover.setInputFiles({ name: 'qa-not-an-image.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    for (const t of [100, 400, 1000, 2500]) {
      await p.waitForTimeout(t);
      const found = await p.evaluate(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (/accept|file type|isn.t|not an image|only images/i.test(n.textContent)) out.push(`${n.parentElement.tagName}.${n.parentElement.className.slice(0, 40)} role=${n.parentElement.closest('[role]')?.getAttribute('role')} :: ${n.textContent.trim().slice(0, 120)}`); } return out; });
      log.push(`after +${t}ms: ${JSON.stringify(found)}`);
    }
    await p.locator('input[type=file][accept="image/*"]').first().scrollIntoViewIfNeeded();
    await p.screenshot({ path: `${env.out}/final-media-wrong-type.png` });
    // Drag-and-drop route
    const zone = p.getByText('Drag your image here').first();
    const dt = await p.evaluateHandle(() => { const d = new DataTransfer(); d.items.add(new File(['%PDF'], 'dropped.pdf', { type: 'application/pdf' })); return d; });
    await zone.dispatchEvent('drop', { dataTransfer: dt });
    await p.waitForTimeout(800);
    const found2 = await p.evaluate(() => [...document.querySelectorAll('[role=alert],[role=status]')].map(e => e.textContent.trim()).filter(Boolean));
    log.push(`after drop: ${JSON.stringify(found2)}`);
    return { log };
  } finally {
    if (id) await p.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
