// Import a valid redirect CSV without a code column; defaults must match editor/API.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5206', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = `${env.api}/api/cms/collections/redirect-rules/records`;
  let headers, source;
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
    source = `/qa-r3-import-no-code-${Date.now()}`;
    await p.getByRole('button', { name: 'Site', exact: true }).click();
    await p.getByRole('navigation', { name: 'Site settings sections' }).getByRole('button', { name: 'Redirects', exact: true }).click();
    const region = p.getByRole('region', { name: 'Redirects' });
    await region.getByRole('button', { name: 'Import', exact: true }).click();
    const dialog = p.getByRole('dialog', { name: /^Import into/ });
    await dialog.waitFor();
    await p.getByLabel('Choose CSV file', { exact: true }).setInputFiles({ name: 'redirect-without-code.csv', mimeType: 'text/csv', buffer: Buffer.from(`sourcePath,targetUrl\n${source},/blog\n`) });
    await p.waitForTimeout(500);
    const preview = await dialog.innerText();
    note(`redirect import preview: ${preview.replace(/\s+/g, ' ').slice(0, 700)}`);
    check(!/Fix \d+ issues/.test(preview) && !/Status code is required|Code is required/i.test(preview), 'redirect import preview accepts omitted status code because 301 is the default');
    await dialog.getByRole('button', { name: 'Import 1 row', exact: true }).click();
    await dialog.waitFor({ state: 'hidden', timeout: 10000 });
    const list = (await api('GET', `${col}?limit=1000`)).data.records;
    const imported = list.find(record => record.values.sourcePath === source);
    note(`imported redirect: ${JSON.stringify(imported?.values)}`);
    check(Boolean(imported) && String(imported.values.statusCode) === '301' && imported.values.permanent === true, 'import applies statusCode 301 and permanent=true when omitted');
    const publicEntry = (await (await p.request.get(`${env.api}/api/content/redirects`)).json()).data.redirects.find(item => item.sourcePath === source);
    check(publicEntry?.statusCode === 301 && publicEntry?.permanent === true && publicEntry?.targetUrl === '/blog', `public redirects route agrees with imported effective code (${JSON.stringify(publicEntry)})`);
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    return { results: log };
  } finally {
    if (headers && source) {
      const list = await api('GET', `${col}?limit=1000`).catch(() => null);
      const record = list?.data?.records?.find(item => item.values.sourcePath === source);
      if (record) await p.request.delete(`${col}/${record.id}`, { headers }).catch(() => {});
    }
    await ctx.close();
  }
}
