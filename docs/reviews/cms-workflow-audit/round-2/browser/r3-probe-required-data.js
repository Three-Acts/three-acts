// Round-3 probe: are required fields enforced in explicit-save ("data") collections?
// Discount code (Code, Type required) and redirect (Source path, Target URL required).
// Fixtures "QA r3 req" / "/qa-r3-req-" are created through the API and deleted.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const note = m => log.push(`NOTE ${m}`), pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  p.on('dialog', d => (d.type() === 'beforeunload' ? d.accept() : d.dismiss()));
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const created = [];
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const ui = async () => [...await p.getByRole('alert').allInnerTexts(), ...await p.getByRole('status').allInnerTexts(), ...await p.locator('[data-field-error]').allInnerTexts()].map(t => t.replace(/\s+/g, ' ')).filter(Boolean);
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) { await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa'); await p.getByRole('button', { name: 'Log in', exact: true }).click(); }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    // Discount code.
    const code = `QAR3REQ${String(stamp).slice(-5)}`;
    const dc = (await api('POST', col('discount-codes'), { values: { code, description: 'QA r3 req', discountType: 'percentage', amount: 10 } }));
    note(`discount create: ok=${dc.ok} ${dc.error?.message ?? ''} type=${dc.data?.values.discountType}`);
    created.push(['discount-codes', dc.data.id]);
    await p.reload(); await p.getByRole('grid').first().waitFor();
    await p.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(code);
    await p.waitForTimeout(400);
    await p.getByRole('gridcell', { name: code, exact: true }).click();
    const codeBox = p.getByRole('textbox', { name: 'Code', exact: true });
    await codeBox.waitFor();
    await codeBox.fill('');
    await p.keyboard.press('ControlOrMeta+s');
    await p.waitForTimeout(1500);
    const stored = await rec('discount-codes', dc.data.id);
    note(`discount code with Code cleared + ⌘S: stored code ${JSON.stringify(stored.values.code)}; UI ${JSON.stringify(await ui())}; Code aria-invalid ${await codeBox.getAttribute('aria-invalid')}`);
    check(stored.values.code === code, 'a required Code cannot be saved empty');
    await p.screenshot({ path: `${out}/${env.tag}-probe-required-discount.png` });
    await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    const g = p.getByRole('alertdialog');
    if (await g.waitFor({ timeout: 1500 }).then(() => true).catch(() => false)) await g.getByRole('button', { name: /Discard/ }).click();
    // Redirect via the API (same save path as the editor).
    const rr = (await api('POST', col('redirect-rules'), { values: { sourcePath: `/qa-r3-req-${stamp}`, targetUrl: '/blog', statusCode: '301' } })).data;
    created.push(['redirect-rules', rr.id]);
    const put = await api('PUT', `${col('redirect-rules')}/${rr.id}`, { expectedModifiedAt: rr.modifiedAt, record: { ...rr, values: { ...rr.values, targetUrl: '' } } });
    note(`redirect PUT with an empty required Target URL: ok=${put.ok} ${put.error?.message ?? ''}; stored ${JSON.stringify((await rec('redirect-rules', rr.id)).values.targetUrl)}`);
    check(!put.ok, 'a redirect cannot be saved with an empty required Target URL');
    return { log };
  } finally {
    for (const [c, id] of created) await p.request.delete(`${col(c)}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
