// Regression for functional review F2: replacing an unavailable reference
// (an author slug with no matching record) by pointer or keyboard must store
// the chosen record, never an empty value. Fixtures are created and deleted
// through the API.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5194', api: 'http://localhost:5195' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(`FAIL ${message}`); results.push(`PASS ${message}`); };
  try {
    const { headers } = await env.signIn(p, { email: 'reference-replace@example.test', password: 'local' });
    // Each choice names the record and, since 8d0359d ("Rebuild multi-references as the
    // purple ReferenceList"), its publish status after it ("Maya Rosenberg Published").
    const maya = () => p.getByRole('option', { name: /^Maya Rosenberg\b/ });
    for (const how of ['pointer', 'keyboard']) {
      const title = `Reference replace ${how} ${Date.now()}`;
      const created = await (await p.request.post(`${env.api}/api/cms/collections/articles/records`, { headers, data: { values: { title, slug: `reference-replace-${how}-${Date.now()}`, author: 'ghost-author' } } })).json();
      const id = created.data.id;
      try {
        await p.reload();
        await env.openCollection(p, 'Articles');
        await p.getByRole('gridcell', { name: title, exact: true }).click();
        const combo = p.getByRole('combobox', { name: 'Author', exact: true });
        await combo.waitFor();
        await p.getByText('This saved reference is unavailable', { exact: false }).waitFor();
        if (how === 'pointer') {
          await combo.click();
          await maya().click();
        } else {
          await combo.focus();
          await p.keyboard.press('Enter');
          await maya().waitFor();
          await maya().focus();
          await p.keyboard.press('Enter');
        }
        let stored = '';
        for (let attempt = 0; attempt < 20 && stored !== 'maya-rosenberg'; attempt++) {
          await p.waitForTimeout(250);
          stored = (await (await p.request.get(`${env.api}/api/cms/collections/articles/records/${id}`, { headers })).json()).data.values.author;
        }
        check(stored === 'maya-rosenberg', `${how}: replacing an unavailable author stores the chosen author (${stored || 'empty'})`);
        check((await combo.textContent()).includes('Maya Rosenberg'), `${how}: the picker shows the chosen author`);
      } finally {
        await p.request.delete(`${env.api}/api/cms/collections/articles/records/${id}`, { headers });
      }
    }
    return results.join('\n');
  } finally {
    await ctx.close();
  }
}
