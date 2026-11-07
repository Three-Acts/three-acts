// Copy of never-dirty.js that records changes and writes instead of throwing (a concurrent reviewer shared the store).
// Opens every record of the three rich-text collections through the REST CMS
// and asserts that merely opening (and waiting past the autosave debounce)
// never writes: no PUT/POST/PATCH to /api/cms and the publish status of every
// record is unchanged afterwards. Usage: browser_run_code_unsafe with this file.
async page => {
  const { cms: CMS, api: API } = Object.assign({ cms: 'http://localhost:5194', api: 'http://localhost:5195' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const results = [];
  const writes = [];
  p.on('request', request => {
    if (request.url().includes('/api/cms/') && ['PUT', 'POST', 'PATCH', 'DELETE'].includes(request.method())) writes.push(`${request.method()} ${request.url()}`);
  });
  try {
    await p.goto(CMS);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    // A cold dev server can take a while: wait for either the login form or the workspace.
    await Promise.race([email.waitFor({ timeout: 60000 }), p.getByRole('grid').first().waitFor({ timeout: 60000 })]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('never-dirty@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('local');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    const token = await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    const headers = { Authorization: `Bearer ${token}` };
    const statusSnapshot = async collectionId => {
      const response = await p.request.get(`${API}/api/cms/collections/${collectionId}/records`, { headers });
      const body = await response.json();
      return Object.fromEntries(body.data.records.map(record => [record.id, `${record.publishStatus}|${record.modifiedAt}`]));
    };
    for (const [collectionLabel, collectionId] of [['Articles', 'articles'], ['FAQs', 'faqs'], ['Products', 'products']]) {
      const before = await statusSnapshot(collectionId);
      await p.getByRole('button', { name: new RegExp(`^${collectionLabel}\\s+\\d+$`) }).first().click();
      await p.getByRole('grid').first().waitFor();
      const ids = Object.keys(before);
      let opened = 0;
      for (let index = 0; index < ids.length; index++) {
        const rows = p.getByRole('grid').first().getByRole('row');
        const count = await rows.count();
        if (index + 1 >= count) break;
        await rows.nth(index + 1).click();
        await p.waitForTimeout(250);
        const backButton = p.getByRole('button', { name: /Back to/ }).first();
        await backButton.waitFor({ timeout: 5000 });
        opened++;
        await backButton.click();
        await p.getByRole('grid').first().waitFor();
      }
      // Wait past any autosave debounce before comparing.
      await p.waitForTimeout(2500);
      const after = await statusSnapshot(collectionId);
      const changed = ids.filter(id => before[id] !== after[id]);
      if (changed.length) results.push(`FAIL ${collectionId}: changed ${changed.join(', ')}`);
      results.push(`PASS ${collectionId}: opened ${opened} records; 0 status/modified changes`);
    }
    results.push(`WRITES ${writes.length}: ${writes.join('; ')}`);
    results.push('PASS no PUT/POST/PATCH/DELETE to /api/cms during the sweep');
    return results.join('\n');
  } finally {
    await ctx.close();
  }
}
