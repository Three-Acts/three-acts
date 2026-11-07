// Round-2 slice D layout checks on the REST/file backend:
// - 1440×1000: record-list pane beside the editor — titles readable (two-line
//   clamp, counted), each row's status described accessibly, the open record
//   has aria-current, and the editor's save/live state line.
// - 390×844: open a record, no horizontal scroll, header actions reachable,
//   the publish menu opens inside the viewport.
// - focusing a field low in the form never scrolls the workspace itself.
// - prefers-reduced-motion: the editor's enter transition collapses.
// Read-only: opens records but never edits.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'layout-review@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const browser = page.context().browser();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  const writes = [];
  const login = async p => {
    p.on('request', request => { if (/\/api\/cms\//.test(request.url()) && request.method() !== 'GET') writes.push(`${request.method()} ${request.url()}`); });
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
  };
  const metrics = {};

  // Desktop: list pane legibility.
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const p = await desktop.newPage();
    await login(p);
    await p.getByRole('gridcell', { name: 'Getting the most out of Field', exact: true }).click();
    const list = p.getByRole('list', { name: 'Articles records', exact: true });
    await list.waitFor();
    const pane = await list.evaluate(ul => {
      const rows = [...ul.querySelectorAll('button')];
      const titles = rows.map(row => row.querySelector('.line-clamp-2'));
      return {
        paneWidth: Math.round(ul.getBoundingClientRect().width),
        rows: rows.length,
        clamped: titles.filter(title => title.scrollHeight > title.clientHeight + 1).length,
        wrapped: titles.filter(title => title.getBoundingClientRect().height > 20).length,
        described: rows.filter(row => {
          const id = row.getAttribute('aria-describedby');
          const label = id && document.getElementById(id)?.textContent;
          // Wording is the status slice's (statusSummary); any non-empty status text counts.
          return Boolean(label && label.trim().length > 0);
        }).length,
        current: rows.filter(row => row.getAttribute('aria-current') === 'true').map(row => row.textContent)
      };
    });
    metrics.listPane = pane;
    check(pane.described === pane.rows, `every row's status has an accessible description (${pane.described}/${pane.rows})`);
    check(pane.current.length === 1 && pane.current[0] === 'Getting the most out of Field', 'the open record has aria-current');
    check(pane.clamped <= Math.ceil(pane.rows * 0.15), `titles readable: ${pane.rows - pane.clamped}/${pane.rows} shown in full within two lines (${pane.wrapped} wrap) at ${pane.paneWidth}px`);
    check(await p.getByRole('button', { name: 'Getting the most out of Field', exact: true }).count() === 1, 'row accessible name stays the title (status is a description)');
    await p.screenshot({ path: `${env.out}/${env.tag}-list-pane-1440.png` });
    // Focusing the lowest field scrolls only the editor body, never the workspace.
    await p.getByRole('textbox', { name: 'SEO description', exact: true }).click();
    await p.waitForTimeout(300);
    const shift = await p.evaluate(() => ({ main: document.querySelector('main').scrollTop, html: document.documentElement.scrollTop, header: Math.round(document.querySelector('header').getBoundingClientRect().top) }));
    metrics.focusShift = shift;
    check(shift.main === 0 && shift.html === 0 && shift.header === 0, `focusing a low field keeps the workspace in place (${JSON.stringify(shift)})`);
    await p.screenshot({ path: `${env.out}/${env.tag}-focus-no-page-shift.png` });
  } finally {
    await desktop.close();
  }

  // Phone: editor at 390×844.
  // Plain 390×844 touch viewport: Chrome's isMobile emulation widens the layout
  // viewport to fit clipped (overflow-hidden) table cells, which would mask a real overflow.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  try {
    const p = await phone.newPage();
    await login(p);
    await p.getByRole('row').filter({ has: p.getByRole('gridcell', { name: 'Getting the most out of Field', exact: true }) }).click();
    await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
    const overflow = await p.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth }));
    metrics.phone = overflow;
    check(overflow.scrollWidth <= overflow.width, `no horizontal scroll at 390px (${overflow.scrollWidth}px)`);
    const menu = p.getByRole('button', { name: 'More publish options', exact: true });
    check(await menu.isVisible(), 'publish actions reachable in the header at 390px');
    const status = p.locator('[role="status"]').filter({ hasText: /^Saved$/ });
    check(await status.count() === 1, 'save state visible at 390px');
    await p.screenshot({ path: `${env.out}/${env.tag}-editor-390.png` });
    await menu.click();
    const popup = p.getByRole('menu');
    await popup.waitFor();
    const box = await popup.boundingBox();
    check(box && box.x >= 0 && box.x + box.width <= 390, 'publish menu opens inside the viewport');
    await p.screenshot({ path: `${env.out}/${env.tag}-editor-390-menu.png` });
    await p.keyboard.press('Escape');
  } finally {
    await phone.close();
  }

  // Reduced motion: the editor's enter transition collapses (global reduced-motion rule).
  const reduced = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  try {
    const p = await reduced.newPage();
    await login(p);
    await p.getByRole('gridcell', { name: 'Getting the most out of Field', exact: true }).click();
    const editor = p.getByRole('region', { name: 'Getting the most out of Field editor', exact: true });
    await editor.waitFor();
    const duration = await editor.evaluate(el => getComputedStyle(el).transitionDuration);
    metrics.reducedMotionTransition = duration;
    check(duration.split(',').every(value => parseFloat(value) <= 0.001), `reduced motion: editor transition is ${duration}`);
  } finally {
    await reduced.close();
  }
  const normal = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  try {
    const p = await normal.newPage();
    await login(p);
    await p.getByRole('gridcell', { name: 'Getting the most out of Field', exact: true }).click();
    const editor = p.getByRole('region', { name: 'Getting the most out of Field editor', exact: true });
    await editor.waitFor();
    const style = await editor.evaluate(el => ({ property: getComputedStyle(el).transitionProperty, duration: getComputedStyle(el).transitionDuration }));
    metrics.motion = style;
    check(/opacity/.test(style.property) && /translate/.test(style.property) && style.duration.split(',').every(value => parseFloat(value) <= 0.2), `editor open motion is transform/opacity only, ≤200ms (${style.property} ${style.duration})`);
  } finally {
    await normal.close();
  }
  check(writes.length === 0, `opening records wrote nothing (${writes.length})`);
  return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, metrics };
}
