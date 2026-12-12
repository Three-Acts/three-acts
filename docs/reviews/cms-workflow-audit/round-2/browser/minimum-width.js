// Site pages port (2026-12-09): the CMS has no narrow layouts. Below 1024px a
// translucent barrier covers the still-visible workspace with a centred warning,
// and the workspace underneath is inert; at 1024px and wider there is no barrier
// and no horizontal scroll, and the records toolbar and settings header stay on
// one 40px row. Replaces small-screens.js and compact-header.js.
// Read-only: opens the Articles table and the General settings section.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'minimum-width@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(`${message}\nafter:\n${results.join('\n')}`); results.push(`PASS ${message}`); };
  const writes = [];
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on('request', request => { if (/\/api\/cms\//.test(request.url()) && request.method() !== 'GET') writes.push(request.url()); });
  try {
    await env.signIn(p, { email: env.email, password: env.password });
    await env.openCollection(p, 'Articles');

    const barrier = p.getByRole('alertdialog', { name: 'This window is too small for the CMS' });
    await p.setViewportSize({ width: 1023, height: 768 });
    await barrier.waitFor();
    check(await barrier.isVisible(), '1023px: the barrier covers the workspace');
    check(await p.locator('.cms-workspace').isVisible(), '1023px: the workspace stays visible under it');
    check(await p.evaluate(() => document.querySelector('.cms-workspace')?.closest('[inert]') !== null), '1023px: the workspace under the barrier is inert');
    await p.screenshot({ path: `${env.out}/${env.tag}-minimum-width-1023.png` });

    await p.setViewportSize({ width: 1024, height: 768 });
    await barrier.waitFor({ state: 'detached' });
    check(await barrier.count() === 0, '1024px: no barrier');
    const toolbar = await p.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      toolbar: Math.round(document.querySelector('[aria-label="Articles actions"]')?.closest('header')?.getBoundingClientRect().height ?? 0)
    }));
    check(toolbar.scrollWidth === 1024, `1024px: no horizontal scroll (${toolbar.scrollWidth})`);
    check(toolbar.toolbar === 40, `1024px: the records toolbar is one 40px row (${toolbar.toolbar})`);

    // Settings opens on its General section since 1fac884 ("Add Settings sections…"):
    // its SettingsHeader (heading, save state, status, Queue to publish, ⋯, Save) took
    // the place of the single "Site settings" header.
    await env.openSection(p, 'Settings');
    const general = p.getByRole('region', { name: 'General', exact: true });
    const heading = general.getByRole('heading', { level: 1, name: 'General', exact: true });
    // The loading header has the same heading. Measure the editor with its actions.
    await general.getByRole('button', { name: 'Save', exact: true }).waitFor();
    await heading.waitFor();
    const header = await heading.evaluate(el => Math.round(el.closest('header').getBoundingClientRect().height));
    check(header === 40, `1024px: the settings header is one 40px row (${header})`);
    await p.screenshot({ path: `${env.out}/${env.tag}-minimum-width-1024.png` });
  } finally {
    await ctx.close();
  }
  check(writes.length === 0, 'nothing was written');
  return { env: { cms: env.cms, api: env.api, tag: env.tag }, results };
}
