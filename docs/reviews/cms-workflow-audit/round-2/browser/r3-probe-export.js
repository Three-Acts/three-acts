// Round-3 probe: selection export controls (read-only; downloads to the review folder).
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const log = [];
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid', { name: 'Articles table' }).waitFor();
    const headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const arts = (await (await p.request.get(`${env.api}/api/cms/collections/articles/records?limit=500`, { headers })).json()).data.records;
    const rich = arts.filter(a => /^## /m.test(a.values.body || '') && /\*\*/.test(a.values.body || ''));
    log.push(`articles ${arts.length}; with ## and **: ${rich.length}; with "- ": ${arts.filter(a => /^- /m.test(a.values.body || '')).length}; any newline: ${arts.filter(a => /\n/.test(a.values.body || '')).length}`);
    log.push(`sample body: ${JSON.stringify(String(arts[0].values.body).slice(0, 200))}`);
    await p.getByRole('button', { name: 'Select', exact: true }).click();
    const pick = rich.length ? rich.slice(0, 2) : arts.slice(0, 2);
    for (const r of pick) await p.locator(`[role="row"][data-record-id="${r.id}"]`).click();
    const btns = await p.getByRole('main').getByRole('button').evaluateAll(els => els.map(e => `${e.textContent.trim()}|${e.getAttribute('aria-label') || ''}|${e.disabled}`));
    log.push(`buttons in selection mode: ${JSON.stringify(btns.slice(0, 20))}`);
    await p.screenshot({ path: `${out}/${env.tag}-probe-export-selection.png` });
    const exp = p.getByRole('main').getByRole('button', { name: /^Export/ }).first();
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), exp.click()]);
    if (d) {
      const path = `${out}/${env.tag}-selected-${d.suggestedFilename()}`;
      await d.saveAs(path);
      const text = (await (await d.createReadStream()).toArray().then(c => Buffer.concat(c).toString('utf8')));
      const lines = text.split(/\r?\n/).filter(Boolean);
      log.push(`download ${d.suggestedFilename()}; ids present: ${pick.map(r => text.includes(r.id)).join(',')}; bodies verbatim: ${pick.map(r => text.includes(`"${String(r.values.body).replace(/"/g, '""')}"`) || text.includes(String(r.values.body))).join(',')}`);
    } else {
      log.push('no download; menu?');
      const items = await p.getByRole('menuitem').allInnerTexts().catch(() => []);
      log.push(`menu items: ${JSON.stringify(items)}`);
    }
    return { log };
  } finally { await ctx.close(); }
}
