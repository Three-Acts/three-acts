// Interface review UX-07 (slice D): writing room on small and zoomed screens.
// At 390×844 (phone) and 720×500 (200% zoom of 1440×1000):
// - with a record open, the top bar and collection picker scroll away; only
//   the one-line record header stays pinned;
// - Duplicate/Delete live in the header's "More actions" menu (no pinned footer);
// - the writing area is ≥ 60% of the viewport height once scrolled to the body;
// - no horizontal scroll;
// - the link popover (Ctrl/Cmd+K) does not cover the selected text.
// Read-only: opens a seeded article; the link popover is cancelled with Escape.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    out: '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/d-composition',
    tag: 'after',
    email: 'small-screens@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const results = [];
  const failures = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  // Popover anchoring belongs to the rich-text slice: measured and reported, failing the run at the end, without hiding the other checks.
  const soft = (condition, message) => { if (condition) results.push(`PASS ${message}`); else { failures.push(message); results.push(`FAIL ${message}`); } };
  const metrics = {};
  const writes = [];
  for (const [width, height] of [[390, 844], [720, 500]]) {
    const ctx = await page.context().browser().newContext({ viewport: { width, height }, hasTouch: true });
    const p = await ctx.newPage();
    p.on('request', request => { if (/\/api\/cms\//.test(request.url()) && request.method() !== 'GET') writes.push(request.url()); });
    try {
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
      await p.getByRole('row').filter({ has: p.getByRole('gridcell', { name: 'Getting the most out of Field', exact: true }) }).click();
      await p.getByRole('textbox', { name: 'Title', exact: true }).waitFor();
      await p.waitForTimeout(400);
      const size = `${width}x${height}`;
      const footer = await p.locator('#record-editor footer').count();
      check(footer === 0, `${size}: no pinned footer`);
      check(await p.getByRole('button', { name: 'More actions', exact: true }).count() === 1, `${size}: Duplicate/Delete are in the header's More actions menu`);
      // Scroll the workspace to the body editor.
      const body = p.locator('.cms-prose').first();
      await body.scrollIntoViewIfNeeded();
      await p.locator('.cms-workspace').evaluate(el => el.scrollBy(0, 200));
      await p.waitForTimeout(200);
      const layout = await p.evaluate(() => {
        const header = document.querySelector('#record-editor header').getBoundingClientRect();
        const topBar = document.querySelector('.cms-workspace > header, .cms-workspace [aria-label="Workspace"]')?.getBoundingClientRect();
        return { headerTop: Math.round(header.top), headerBottom: Math.round(header.bottom), topBarBottom: topBar ? Math.round(topBar.bottom) : null, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, width: innerWidth };
      });
      metrics[size] = layout;
      check(layout.headerTop === 0, `${size}: the record header stays pinned at the top`);
      check(layout.topBarBottom === null || layout.topBarBottom <= 0, `${size}: the top bar has scrolled away`);
      const writing = (layout.height - layout.headerBottom) / layout.height;
      metrics[size].writingShare = Math.round(writing * 100);
      check(writing >= 0.6, `${size}: writing area is ${Math.round(writing * 100)}% of the viewport height`);
      check(layout.scrollWidth <= layout.width, `${size}: no horizontal scroll`);
      await p.screenshot({ path: `${env.out}/${env.tag}-small-${size}.png` });

      // Link popover vs the selection: select the body's first line and press Ctrl/Cmd+K.
      await body.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await body.click({ position: { x: 20, y: 12 } });
      // Select the first line with a DOM range: on macOS Home/End scroll the page instead
      // of moving the caret, which would move the text away from where it was measured.
      await body.evaluate(el => {
        const first = el.querySelector('p, h2, h3, li') ?? el;
        const range = document.createRange();
        range.selectNodeContents(first);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      });
      await p.waitForTimeout(100);
      const selection = await p.evaluate(() => {
        const range = window.getSelection()?.getRangeAt(0);
        const rects = range ? [...range.getClientRects()] : [];
        const first = rects[0];
        return first ? { top: Math.round(first.top), bottom: Math.round(first.bottom), left: Math.round(first.left), right: Math.round(first.right) } : null;
      });
      const headerBottom = await p.evaluate(() => Math.round(document.querySelector('#record-editor header').getBoundingClientRect().bottom));
      check(Boolean(selection) && selection.top >= headerBottom, `${size}: the selected text is not under the pinned header`);
      await p.keyboard.press('ControlOrMeta+k');
      const popover = p.getByRole('dialog').filter({ has: p.getByRole('textbox') }).last();
      await popover.waitFor({ timeout: 5000 });
      const box = await popover.boundingBox();
      const overlaps = Boolean(selection && box && box.y < selection.bottom && box.y + box.height > selection.top && box.x < selection.right && box.x + box.width > selection.left);
      metrics[size].selection = selection;
      metrics[size].popover = box && { y: Math.round(box.y), height: Math.round(box.height) };
      await p.screenshot({ path: `${env.out}/${env.tag}-small-${size}-link-popover.png` });
      soft(!overlaps, `${size}: the link popover does not cover the selected text`);
      await p.keyboard.press('Escape');
    } finally {
      await ctx.close();
    }
  }
  check(writes.length === 0, 'nothing was written');
  if (failures.length) throw new Error(`${failures.join('; ')} — ${JSON.stringify({ results, metrics })}`);
  return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, metrics };
}
