// Final review N4 / N5: typing and saving re-render only what changed.
// Counts function-component renders through a stub React DevTools hook (a
// component rendered iff its first hook object is new), like the reviewer's
// render-count probe:
// - N4: plain typing in a long rich-text body never re-renders the toolbar
//   (it renders only when its active-state snapshot changes);
// - N5: an autosave landing does not re-render every field slot.
// One fixture article is created through the API and deleted afterwards.
async page => {
  const env = Object.assign({
    cms: 'http://localhost:5194',
    api: 'http://localhost:5195',
    tag: 'after',
    email: 'render-counts@example.test',
    password: 'audit-local'
  }, globalThis.CMS_AUDIT_ENV || page.cmsAuditEnv || {});
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  const results = [];
  const check = (condition, message) => { if (!condition) throw new Error(message); results.push(`PASS ${message}`); };
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  await page.addInitScript(() => {
    const last = new WeakMap();
    window.__renders = {};
    window.__counting = false;
    const nameOf = fiber => {
      const type = fiber.type;
      if (!type) return null;
      if (typeof type === 'function') return type.displayName || type.name;
      if (type.type && typeof type.type === 'function') return type.type.displayName || type.type.name;
      if (type.render) return type.render.displayName || type.render.name;
      return null;
    };
    const walk = fiber => {
      for (let node = fiber; node; node = node.sibling) {
        if ((node.tag === 0 || node.tag === 15 || node.tag === 11) && node.memoizedState) {
          const key = last.has(node) ? node : node.alternate && last.has(node.alternate) ? node.alternate : node;
          if (last.get(key) !== node.memoizedState) {
            if (window.__counting) {
              const name = nameOf(node);
              if (name) window.__renders[name] = (window.__renders[name] || 0) + 1;
            }
            last.set(node, node.memoizedState);
            if (node.alternate) last.set(node.alternate, node.memoizedState);
          }
        }
        if (node.child) walk(node.child);
      }
    };
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true, renderers: new Map(), inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onPostCommitFiberRoot() {}, onCommitFiberUnmount() {},
      onCommitFiberRoot(_id, root) { walk(root.current); }
    };
  });
  const base = `${env.api}/api/cms/collections/articles/records`;
  let headers;
  let id;
  try {
    await page.goto(`${env.cms}/`);
    await Promise.race([
      page.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}),
      page.getByRole('button', { name: /^Publish site/ }).waitFor().catch(() => {})
    ]);
    if (await page.getByRole('textbox', { name: 'Email', exact: true }).isVisible()) {
      await page.getByRole('textbox', { name: 'Email', exact: true }).fill(env.email);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(env.password);
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid', { name: 'Articles table', exact: true }).waitFor();
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token);
    headers = { Authorization: `Bearer ${token}` };
    const stamp = Date.now();
    const body = Array.from({ length: 40 }, (_, index) => `## Section ${index}\n\nParagraph ${index} with **bold**, *italic* and a [link](https://example.com/${index}). ` + 'word '.repeat(60)).join('\n\n');
    const created = (await (await page.request.post(base, { headers, data: { values: { title: `Render counts ${stamp}`, slug: `render-counts-${stamp}`, excerpt: 'Fixture.', body } } })).json()).data;
    id = created.id;
    await page.reload();
    await page.getByRole('gridcell', { name: created.values.title, exact: true }).click();
    const excerpt = page.getByRole('textbox', { name: 'Excerpt', exact: true });
    await excerpt.waitFor();
    const prose = page.locator('.ProseMirror').first();
    await prose.waitFor();
    await page.waitForTimeout(500);
    const count = async action => {
      await page.evaluate(() => { window.__renders = {}; window.__counting = true; });
      await action();
      await page.evaluate(() => { window.__counting = false; });
      return page.evaluate(() => window.__renders);
    };

    // N4: plain typing at the end of the body (one priming key so Undo is already available).
    await prose.click();
    await page.keyboard.press('ControlOrMeta+End');
    await page.keyboard.press('a');
    await page.waitForTimeout(200);
    const typing = await count(async () => { for (const key of 'vwxyz') await page.keyboard.press(key); });
    check((typing.RichTextToolbar || 0) === 0 && (typing.ToolbarButton || 0) === 0, `5 body keystrokes re-render the toolbar 0 times (RichTextToolbar ${typing.RichTextToolbar || 0}, ToolbarButton ${typing.ToolbarButton || 0})`);
    await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor({ timeout: 10000 });

    // N5: an autosave landing. Type one key, let it render, then count while the save runs and lands.
    await excerpt.click();
    await excerpt.press('End');
    await excerpt.press('!');
    await page.waitForTimeout(150);
    const saving = await count(async () => {
      await page.getByRole('status').filter({ hasText: /^Saved$/ }).waitFor({ timeout: 10000 });
      await page.waitForTimeout(200);
    });
    check((saving.FieldSlot || 0) <= 2, `an autosave landing re-renders ${saving.FieldSlot || 0} field slots (not every field)`);
    const saved = (await (await page.request.get(`${base}/${id}`, { headers })).json()).data;
    check(saved.values.excerpt === 'Fixture.!', 'the autosave stored the edit');
    return { env: { cms: env.cms, api: env.api, tag: env.tag }, results, counts: { typing, saving } };
  } finally {
    if (id && headers) await page.request.delete(`${base}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
