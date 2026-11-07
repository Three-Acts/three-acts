// Select typed rich-text text, open Cmd/Ctrl+K, and verify the exact stored link.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5216', api: 'http://localhost:5207', tag: 'functional-r3' }, page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage(); const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = `${env.api}/api/cms/collections/articles/records`;
  let headers, id, slug;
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
    const stamp = Date.now(); slug = `qa-r3-link-select-${stamp}`;
    await p.getByRole('button', { name: 'New Article', exact: true }).click();
    await p.getByRole('textbox', { name: 'Title', exact: true }).fill(`QA r3 selected link ${stamp}`);
    await p.getByRole('textbox', { name: 'Slug', exact: true }).fill(slug);
    await p.getByRole('textbox', { name: 'Excerpt', exact: true }).fill('Selected-text link workflow.');
    const body = p.locator('[contenteditable="true"]').first();
    await body.click(); await p.keyboard.type('Read the docs');
    for (let index = 0; index < 'Read the docs'.length; index++) await p.keyboard.press('Shift+ArrowLeft');
    const selected = await p.evaluate(() => window.getSelection()?.toString() ?? '');
    note(`selection before popover=${JSON.stringify(selected)}`);
    await p.keyboard.press('ControlOrMeta+k');
    const linkInput = p.getByPlaceholder('https://… or /shop/…');
    await linkInput.waitFor(); await linkInput.fill('https://threeacts.dev/docs'); await linkInput.press('Enter');
    await p.waitForTimeout(400);
    const renderedLinks = await body.locator('a[href="https://threeacts.dev/docs"]').count();
    note(`rendered link count=${renderedLinks}; body text=${JSON.stringify(await body.innerText())}`);
    check(selected === 'Read the docs' && renderedLinks === 1, 'Cmd/Ctrl+K applies the URL to the selected text');
    await p.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === 'Saved'), null, { timeout: 12000 });
    const records = (await api('GET', `${col}?limit=1000`)).data.records;
    const record = records.find(item => item.values.slug === slug); id = record?.id;
    const markdown = String(record?.values?.body ?? '');
    note(`stored body=${JSON.stringify(markdown)}`);
    check(markdown.includes('[Read the docs](https://threeacts.dev/docs)') && !markdown.includes('Read the docshttps://threeacts.dev/docs'), 'stored body keeps the selected label inside the Markdown link');
    await p.screenshot({ path: `${env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r3/functional'}/${env.tag}-selected-link.png` });
    return { results: log };
  } catch (e) {
    fail(`harness interaction: ${String(e.message || e).split('\n')[0]}`);
    return { results: log };
  } finally {
    if (headers && slug && !id) {
      const records = await api('GET', `${col}?limit=1000`).catch(() => null);
      id = records?.data?.records?.find(item => item.values.slug === slug)?.id;
    }
    if (headers && id) await p.request.delete(`${col}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
