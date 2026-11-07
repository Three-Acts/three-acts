// Final interface review UXF-01 / UXF-15: compact headers (390×844 and 720×500).
// - Record editor: the status stays visible (glyph + LIVE chip, words for screen
//   readers), Revert to live version is reachable from the publish menu, and the
//   title has a row of its own (not truncated to a few characters).
// - Site and Page settings: the same header shape — title and save state, then
//   the actions — in at most two rows, with no horizontal overflow.
// Read-only: opens menus and the Revert confirmation, then cancels.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'compact-header@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(`${message}\nafter:\n${results.join('\n')}`); results.push(`PASS ${message}`); };
  const contexts = [];
  try {
    for (const [width, height] of [[390, 844], [720, 500]]) {
      const size = `${width}x${height}`;
      const ctx = await page.context().browser().newContext({ viewport: { width, height } });
      contexts.push(ctx);
      const p = await ctx.newPage();
      p.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
      await p.goto(`${env.cms}/`);
      await Promise.race([
        p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
        p.getByRole('button', { name: /^Publish site/ }).waitFor().catch(() => {})
      ]);
      if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
        await p.getByRole('textbox', { name: 'Email', exact: true }).fill(env.email);
        await p.getByRole('textbox', { name: 'Password', exact: true }).fill(env.password);
        await p.getByRole('button', { name: 'Log in', exact: true }).click();
      }
      await p.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
      const token = await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
      const records = (await (await p.request.get(`${env.api}/api/cms/collections/articles/records`, { headers: { Authorization: `Bearer ${token}` } })).json()).data.records;
      // A live article with draft changes: the case the reviewer could not revert.
      const target = records.find(record => record.liveValues && record.publishStatus === 'draft' && JSON.stringify(record.values) !== JSON.stringify(record.liveValues));
      if (!target) throw new Error('no live article with draft changes in the store');
      await p.locator(`[role="row"][data-record-id="${target.id}"]`).click();
      const heading = p.locator('[data-record-heading]');
      await heading.waitFor();
      await p.waitForTimeout(300);
      const layout = await p.evaluate(() => {
        const header = document.querySelector('header[data-compact]');
        const title = document.querySelector('[data-record-heading]');
        const back = header?.querySelector('button[aria-label="Back to table"]');
        const h = header?.getBoundingClientRect();
        return {
          compact: Boolean(header),
          headerHeight: h ? Math.round(h.height) : 0,
          titleWidth: Math.round(title.getBoundingClientRect().width),
          headerWidth: h ? Math.round(h.width) : 0,
          titleBelowControls: back ? title.getBoundingClientRect().top >= back.getBoundingClientRect().bottom - 1 : false,
          overflow: document.documentElement.scrollWidth > innerWidth
        };
      });
      check(layout.compact, `${size}: the editor uses the compact header`);
      check(layout.titleBelowControls && layout.titleWidth >= layout.headerWidth - 40, `${size}: the title has its own full-width row (${layout.titleWidth} of ${layout.headerWidth}px)`);
      check(!layout.overflow, `${size}: no horizontal overflow`);
      const header = p.locator('header[data-compact]');
      check(await header.getByText('Live', { exact: true }).isVisible(), `${size}: the LIVE chip is visible in the header`);
      check((await header.locator('.sr-only').allInnerTexts()).some(text => /Draft, live version on the site/.test(text)), `${size}: the status is named for screen readers ("Draft, live version on the site")`);
      await header.locator('[data-publish-actions] button').last().click();
      const revert = p.getByRole('menuitem', { name: 'Revert to live version', exact: true });
      await revert.waitFor({ timeout: 5000 });
      check(await revert.isVisible(), `${size}: the publish menu offers Revert to live version`);
      await p.screenshot({ path: `${env.out}/${env.tag}-compact-header-menu-${size}.png` });
      await revert.click();
      const confirm = p.getByRole('alertdialog');
      await confirm.waitFor();
      check(/Revert to the live version/.test(await confirm.innerText()), `${size}: Revert asks first`);
      await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
      await confirm.waitFor({ state: 'detached' });

      // Settings headers.
      // Page settings opens its first page (a page picker replaces the list on narrow screens).
      for (const [tab, open] of [['Site', null], ['Page', null]]) {
        await p.getByRole('button', { name: 'Back to table', exact: true }).click().catch(() => {});
        await p.getByRole('button', { name: tab, exact: true }).click();
        if (open) await open();
        await p.getByRole('button', { name: 'Save', exact: true }).waitFor();
        await p.waitForTimeout(300);
        const settings = await p.evaluate(() => {
          const save = [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Save');
          const header = save?.closest('header');
          const items = header ? [...header.querySelectorAll('h1, h2, [role="status"], button')].filter(el => el.getBoundingClientRect().height > 0) : [];
          const rows = new Set(items.map(el => Math.round(el.getBoundingClientRect().top / 8)));
          return { height: header ? Math.round(header.getBoundingClientRect().height) : 0, rows: rows.size, overflow: document.documentElement.scrollWidth > innerWidth };
        });
        check(settings.height <= 112 && !settings.overflow, `${size}: the ${tab} settings header fits in two rows (${settings.height}px, no overflow)`);
        await p.screenshot({ path: `${env.out}/${env.tag}-compact-header-${tab.toLowerCase()}-${size}.png` });
      }
    }
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
  } finally {
    for (const ctx of contexts) await ctx.close().catch(() => {});
  }
}
