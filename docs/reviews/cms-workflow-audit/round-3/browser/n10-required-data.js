// Required fields are enforced on explicit-save data collections with field errors.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5206', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  let headers, discount, redirect;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test'); await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    const stamp = Date.now();
    const code = `QA3${String(stamp).slice(-7)}`;
    const created = await api('POST', col('discount-codes'), { values: { code, description: 'required fields fixture', discountType: 'percentage', amount: 10 } });
    check(created.ok, `valid discount fixture created (${created.error?.message ?? 'ok'})`);
    if (!created.ok) return { results: log };
    discount = created.data;
    await p.reload(); await p.getByRole('grid').first().waitFor();
    await p.getByRole('button', { name: /^Discount codes\s+\d+$/ }).click();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(code);
    await p.waitForTimeout(300);
    await p.getByRole('gridcell', { name: code, exact: true }).click();
    const codeField = p.getByRole('textbox', { name: 'Code', exact: true });
    await codeField.fill(''); await p.keyboard.press('ControlOrMeta+s');
    const fieldError = p.locator('[data-field-error]').filter({ hasText: /Code is required/i });
    await fieldError.waitFor({ timeout: 8000 });
    const stored = (await api('GET', `${col('discount-codes')}/${discount.id}`)).data;
    note(`blank required Code: aria-invalid=${await codeField.getAttribute('aria-invalid')}; error=${await fieldError.innerText()}; stored=${JSON.stringify(stored.values.code)}; UI=${JSON.stringify(await p.locator('[role="status"], [role="alert"]').allInnerTexts())}`);
    check(await codeField.getAttribute('aria-invalid') === 'true' && stored.values.code === code, 'explicit save refuses blank Code, points to the field, and leaves stored data unchanged');
    await p.screenshot({ path: `${out}/${env.tag}-n10-required-discount.png` });
    await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    const guard = p.getByRole('alertdialog');
    if (await guard.waitFor({ timeout: 1000 }).then(() => true).catch(() => false)) await guard.getByRole('button', { name: /Discard/ }).click();

    await p.getByRole('button', { name: 'Site', exact: true }).click();
    await p.getByRole('navigation', { name: 'Site settings sections' }).getByRole('button', { name: 'Redirects', exact: true }).click();
    const region = p.getByRole('region', { name: 'Redirects' });
    const [createdRedirect] = await Promise.all([
      p.waitForResponse(r => r.url().endsWith('/collections/redirect-rules/records') && r.request().method() === 'POST'),
      region.getByRole('button', { name: /^New redirect$/ }).click()
    ]);
    redirect = (await createdRedirect.json()).data;
    const src = p.getByRole('textbox', { name: 'Source path', exact: true });
    const target = p.getByRole('textbox', { name: 'Target URL', exact: true });
    await src.fill(`/qa-r3-required-target-${stamp}`);
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    const targetError = p.locator('[data-field-error]').filter({ hasText: /Target URL is required/i });
    await targetError.waitFor({ timeout: 8000 });
    const blankTargetStored = (await api('GET', `${col('redirect-rules')}/${redirect.id}`)).data;
    note(`blank required Target URL: statusCode=${JSON.stringify(blankTargetStored.values.statusCode)} invalid=${await target.getAttribute('aria-invalid')} field error=${await targetError.innerText()}`);
    check(await target.getAttribute('aria-invalid') === 'true' && blankTargetStored.values.targetUrl === '', 'redirect save refuses blank Target URL and shows the field error');
    await target.fill('/blog');
    await p.getByRole('button', { name: 'Save', exact: true }).click();
    await p.getByRole('status').filter({ hasText: 'Saved' }).waitFor();
    const complete = (await api('GET', `${col('redirect-rules')}/${redirect.id}`)).data;
    check(complete.values.targetUrl === '/blog' && String(complete.values.statusCode) === '301' && complete.values.permanent === true, 'valid redirect save keeps the effective 301 default');
    await p.screenshot({ path: `${out}/${env.tag}-n10-required-redirect.png` });
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    await p.screenshot({ path: `${out}/${env.tag}-n10-required-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    if (headers && discount?.id) await p.request.delete(`${col('discount-codes')}/${discount.id}`, { headers }).catch(() => {});
    if (headers && redirect?.id) await p.request.delete(`${col('redirect-rules')}/${redirect.id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
