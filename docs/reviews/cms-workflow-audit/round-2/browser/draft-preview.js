// Opt-in. Run against a disposable API, Source and the Web draft renderer.
async page => {
  const env = page.cmsAuditEnv;
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 950 } });
  const p = await ctx.newPage();
  const slug = 'preview-' + Date.now();
  const title = 'A weekend in the Cape Winelands';
  const results = [];
  const check = (ok, label) => {
    if (!ok) throw new Error(label);
    results.push('PASS ' + label);
  };
  const requests = [];
  p.on('request', request => {
    if (request.url().endsWith('/api/cms/preview')) requests.push(request.postDataJSON());
    if (request.url().endsWith('/api/cms/publish')) requests.push('publish');
  });
  const button = name => p.getByRole('button', { name, exact: true });
  const frame = p.frameLocator('iframe');
  const articles = env.api + '/api/cms/collections/articles/records';
  let headers;
  try {
    ({ headers } = await env.signIn(p));
    await env.openCollection(p, 'Articles');
    await button('New Article').click();
    const field = name => p.getByRole('textbox', { name, exact: true });
    await field('Title').fill('First version');
    await field('Slug').fill(slug);
    await field('Excerpt').fill('From the mountain passes of Stellenbosch to the orchards of Franschhoek, a few favourite stops along the way.');
    await p.locator('[contenteditable="true"]').first().fill('We took the old road out of town before sunrise. By the time we reached the pass, the first light had reached the vineyards.');
    await field('Title').fill(title);
    const response = p.waitForResponse(res => res.url().endsWith('/api/cms/preview'), { timeout: 25000 });
    await button('Preview').click();
    const first = await response;
    if (!first.ok()) throw new Error('Preview returned ' + first.status() + ' ' + (await first.json()).error?.code);
    const data = (await first.json()).data;
    check(data.path === '/blog/' + slug, 'opens the newly saved article on its own Web route');
    await frame.locator('h1').filter({ hasText: title }).waitFor({ timeout: 7000 });
    check(await frame.locator('style').count() > 0, 'renders website styles and the latest title');
    check(await p.locator('iframe').getAttribute('sandbox') === 'allow-scripts' &&
      await frame.locator('iframe,script[src]').count() === 0 &&
      await frame.locator('script').evaluateAll(nodes => nodes.every(node => node.nonce.length === 32)) &&
      !await frame.locator('html').evaluate(el => el.inert), 'only trusted runtime scripts run in an opaque interactive sandbox');
    if (data.runtime) {
      await frame.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached', timeout: 8000 });
      check(true, 'website components hydrate using the private build');
    }
    const header = p.locator('header').first();
    const picker = header.getByRole('combobox', { name: 'Preview page' });
    const refresh = header.getByRole('button', { name: 'Refresh preview' });
    const checkBar = async expectedWidth => {
      const [bar, select, icon, canvas] = await Promise.all([header, picker, refresh, p.locator('iframe')].map(item => item.boundingBox()));
      const innerWidth = await frame.locator('html').evaluate(() => window.innerWidth);
      check(canvas.width === expectedWidth && innerWidth === expectedWidth, 'website media queries see the selected ' + expectedWidth + 'px viewport');
      check(bar.height === 40 && canvas.y === bar.y + bar.height, 'preview starts immediately below the 40px top bar');
      check(Math.abs((select.x + icon.x + icon.width) / 2 - bar.width / 2) < 1 && select.y === icon.y, 'page picker and refresh share the centre of the top bar');
    };
    await checkBar(1280);
    await p.screenshot({ path: env.out + '/draft-desktop.png' });
    await p.getByLabel('Tablet, 768 px', { exact: true }).first().click();
    await p.locator('iframe[title$="768 px"]').waitFor();
    await checkBar(768);
    await p.screenshot({ path: env.out + '/draft-tablet.png' });
    await p.getByLabel('Mobile, 390 px', { exact: true }).first().click({ timeout: 4000 });
    await p.locator('iframe[title$="390 px"]').waitFor();
    check(requests.length === 1, 'resizes without rebuilding the preview');
    await checkBar(390);
    await p.screenshot({ path: env.out + '/draft-mobile.png' });
    await p.setViewportSize({ width: 1024, height: 800 });
    await checkBar(390);
    check((await picker.innerText()).trim() === title, 'picker shows the working record title instead of the route');
    check(await picker.getByRole('img', { name: 'CMS item' }).count() === 1 &&
      await picker.getByRole('img', { name: 'Unpublished' }).count() === 1, 'the new CMS item and its unpublished state use separate accessible icons');
    await picker.click({ timeout: 5000 });
    const menu = p.getByRole('listbox');
    await menu.waitFor();
    const geometry = await menu.evaluate(el => {
      const viewport = el.querySelector('[data-scroll-viewport]');
      const selected = el.querySelector('[role=option][aria-selected=true]');
      return {
        width: el.offsetWidth, height: el.offsetHeight, viewport: Boolean(viewport),
        scrolls: viewport && viewport.scrollHeight > viewport.clientHeight,
        long: el.querySelectorAll('[role=option]').length > 16,
        selectedIcons: selected?.querySelectorAll('svg').length,
        selectedBackground: selected && getComputedStyle(selected).backgroundColor
      };
    });
    check(geometry.viewport && geometry.selectedIcons === 2 && geometry.selectedBackground &&
      geometry.selectedBackground !== 'rgba(0, 0, 0, 0)', 'the scroll area highlights the selection with only the type and status icons');
    check(Math.abs(geometry.width - (await picker.boundingBox()).width) < 2 && geometry.height <= 288 &&
      (!geometry.long || geometry.scrolls), 'picker list matches the trigger and scrolls within 288px');
    check(!(await p.getByRole('option').allTextContents()).some(label => label.trim().startsWith('/')), 'no raw paths in the page list');
    await p.screenshot({ path: env.out + '/draft-menu.png', animations: 'disabled' });
    await p.getByRole('option').filter({ hasText: /^Journal$/ }).click({ timeout: 5000 });
    await frame.locator('body').filter({ hasText: title }).waitFor({ timeout: 25000 });
    check(requests.at(-1).path === '/blog' && requests.at(-1).target?.recordId === requests[0].target.recordId,
      'the page picker shows the same unpublished article on the journal index');
    await frame.getByRole('link').filter({ hasText: title }).first().click();
    await frame.locator('h1').filter({ hasText: title }).waitFor({ timeout: 25000 });
    check(requests.length === 3 && requests.at(-1).path === '/blog/' + slug &&
      requests.at(-1).target?.recordId === requests[0].target.recordId && (await picker.innerText()).trim() === title,
      'a website link opens the private article and keeps the picker and draft target in sync');
    await button('Refresh preview').click();
    await frame.locator('body').filter({ hasText: title }).waitFor({ timeout: 25000 });
    check(requests.length === 4, 'refresh requests a fresh snapshot');
    await button('Back to editing').click();
    check(await field('Title').inputValue() === title, 'keeps the editor open with the saved value');
    await field('Title').fill('After the harvest');
    await button('Preview').click();
    await frame.locator('h1').filter({ hasText: 'After the harvest' }).waitFor({ timeout: 25000 });
    check(requests.length === 5, 'rebuilds with new edits after returning from preview');
    const publicResult = await p.request.get(env.api + '/api/content/collections/articles/records');
    check(publicResult.ok() && !(await publicResult.text()).includes(slug) && !requests.includes('publish'), 'does not publish or expose the private draft');
    // Exercise a custom compiled page module independently of the template's Astro islands.
    const entry = '/_astro/size-slider.js';
    const moduleText = `const slider = document.querySelector('input');
      slider.addEventListener('input', () => { document.querySelector('output').textContent = slider.value; });`;
    await p.route('**/api/cms/preview', route => route.fulfill({ json: { ok: true, data: {
      assetOrigin: data.assetOrigin, path: '/', paths: ['/'],
      html: '<head><script type="module" src="' + entry + '"></script></head>' +
        '<body><details><summary>Sizes</summary><input type="range" value="40"><output></output></details></body>',
      runtime: { modules: { [entry]: btoa(moduleText) }, scripts: [] }
    } } }), { times: 1 });
    await button('Refresh preview').click();
    await frame.locator('summary').click();
    await frame.getByRole('slider').press('ArrowRight');
    check(await frame.locator('output').innerText() === '41', 'custom page modules bind to parsed controls inside a working accordion');
    // The editor's frame policy also applies to navigation requested by website code.
    const blocked = p.evaluate(() => new Promise(resolve => {
      document.addEventListener('securitypolicyviolation', event => {
        if (event.effectiveDirective === 'frame-src') resolve(event.blockedURI);
      });
      setTimeout(() => resolve(''), 3000);
    }));
    const destination = new URL('/preview-navigation-test', p.url()).href;
    await frame.locator('body').evaluate((_, url) => window.location.assign(url), destination);
    check(await blocked === destination, 'the parent blocks the frame from navigating directly to a served page');
    return { results: results.join('\n') };
  } finally {
    if (headers) {
      const rows = (await (await p.request.get(articles, { headers })).json()).data?.records ?? [];
      for (const row of rows.filter(r => r.values.slug === slug)) await p.request.delete(articles + '/' + row.id, { headers });
    }
    await ctx.close();
  }
}
