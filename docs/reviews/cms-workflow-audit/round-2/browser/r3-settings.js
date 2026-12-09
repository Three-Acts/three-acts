// Round-3 functional review (copied from final-settings.js, fixtures renamed; revert-from-queued and N6 checks added), area 6.
// Site settings and the "Terms" page are edited and restored to their original
// values and status (the finally block re-PUTs the originals if a step fails).
// Promotion of page-settings is attempted only when its queue holds nothing but
// the Terms page. Redirect fixtures use "qa-r3-" source paths and are deleted.
async page => {
  const env = Object.assign({ cms: 'http://localhost:5196', api: 'http://localhost:5195', tag: 'r3' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/cms-audit-r2/review-functional-r3';
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  await p.route('**/api/deploy**', r => r.abort());
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const step = async (name, fn) => { try { await fn(); } catch (e) { fail(`${name}: threw ${String(e.message || e).split('\n')[0]}`); await p.screenshot({ path: `${out}/${env.tag}-settings-error-${name}.png` }).catch(() => {}); } };
  const statusIs = (label, timeout = 12000) => p.waitForFunction(text => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent === text), label, { timeout });
  const dialogs = [];
  p.on('dialog', d => { dialogs.push(d.type()); d.type() === 'beforeunload' ? d.accept() : d.dismiss(); });
  const stamp = Date.now();
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  let headers;
  const api = async (method, url, data) => (await p.request.fetch(url, { method, headers, data })).json();
  const rec = async (c, id) => (await api('GET', `${col(c)}/${id}`)).data;
  const pubOf = async (c, id) => (await (await p.request.get(`${env.api}/api/content/collections/${c}/records?limit=500`)).json()).data.records.find(r => r.id === id);
  const originals = [];
  const createdRedirects = [];
  const puts = [];
  p.on('request', r => { if (r.method() === 'PUT' && r.url().includes('/api/cms/')) puts.push({ t: Date.now(), u: r.url(), body: r.postData() || '' }); });
  const liveState = () => p.getByText(/Live site is up to date|Draft changes — live site unchanged|Queued — |Not on the live site/).first().innerText().catch(() => '');
  const menuItems = async () => {
    const trigger = p.getByRole('button', { name: 'More publish options', exact: true });
    if (!(await trigger.count())) return [];
    await trigger.click();
    await p.getByRole('menuitem').first().waitFor();
    const items = await p.getByRole('menuitem').allInnerTexts();
    await p.keyboard.press('Escape');
    await p.getByRole('menu').waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
    return items;
  };
  try {
    await p.goto(env.cms);
    await Promise.race([p.getByRole('textbox', { name: 'Email', exact: true }).waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await p.getByRole('textbox', { name: 'Email', exact: true }).isVisible().catch(() => false)) {
      await p.getByRole('textbox', { name: 'Email', exact: true }).fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };
    const site0 = (await api('GET', `${col('site-settings')}?limit=5`)).data.records[0];
    originals.push(['site-settings', structuredClone(site0)]);

    // 1. Site settings: Save keeps the status; ⌘S anywhere; JSON-LD @type; Queue / Move to draft / Revert; guard.
    await step('site', async () => {
      await p.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
      const region = p.getByRole('region', { name: 'Site settings' });
      const handle = p.getByRole('textbox', { name: 'Twitter handle', exact: true });
      await handle.waitFor();
      const save = region.getByRole('button', { name: 'Save', exact: true });
      note(`site header at open: live="${await liveState()}" menu=${JSON.stringify(await menuItems())} queue=${await region.getByRole('button', { name: 'Queue to publish', exact: true }).count()} revert=${await p.getByRole('button', { name: 'Revert to live version', exact: true }).count()}`);
      check(await save.isDisabled(), 'Save is disabled while clean');
      await handle.fill('@qa_r3');
      check(await p.getByText(/Unsaved/).count() >= 1 && await save.isEnabled(), 'editing shows Unsaved and enables Save');
      await save.click();
      await statusIs('Saved');
      const s1 = await rec('site-settings', site0.id);
      check(s1.values.twitterHandle === '@qa_r3' && s1.publishStatus === site0.publishStatus, `Save stores the value and keeps the status (${s1.publishStatus})`);
      check((await pubOf('site-settings', site0.id))?.values.twitterHandle === site0.liveValues?.twitterHandle, 'the public route still serves the live handle');
      // ⌘S from anywhere: guard Cancel leaves focus outside the panel.
      await handle.fill('@qa_r32');
      await p.getByRole('button', { name: 'CMS', exact: true }).click();
      const guard = p.getByRole('alertdialog');
      const guarded = await guard.waitFor({ timeout: 3000 }).then(() => true).catch(() => false);
      check(guarded, 'leaving dirty site settings asks first');
      if (guarded) await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(await handle.inputValue() === '@qa_r32', 'guard Cancel keeps the edit');
      const outside = await p.evaluate(() => !document.activeElement?.closest('[aria-label="Site settings"]'));
      const n = puts.length;
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForTimeout(800);
      check(outside && puts.length > n, `⌘/Ctrl+S saves with focus outside the settings panel (focus outside=${outside}, PUTs ${puts.length - n})`);
      check((await rec('site-settings', site0.id)).values.twitterHandle === '@qa_r32', '⌘S stored the value');
      // JSON-LD @type.
      const schema = p.getByRole('textbox', { name: 'Sitewide schema markup', exact: true }).or(p.getByRole('textbox', { name: 'Schema markup', exact: true })).first();
      const schemaBefore = await schema.inputValue();
      await schema.fill('{"@context": "https://schema.org", "name": "No type"}');
      await p.waitForTimeout(300);
      const msg = (await region.innerText()).match(/[^\n]*@type[^\n]*/)?.[0];
      let n0 = puts.length;
      if (await save.isEnabled()) await save.click();
      await p.waitForTimeout(600);
      check(await schema.getAttribute('aria-invalid') === 'true' && /needs an "@type"/.test(msg || '') && puts.length === n0, `JSON-LD without @type is refused inline and Save writes nothing (${msg})`);
      await schema.fill('{"@context": "https://schema.org", "@graph": [{"@type": "Organization", "name": "X"}]}');
      await p.waitForTimeout(300);
      check(/Valid JSON-LD · 1 object/.test(await region.innerText()), 'an @graph container is accepted');
      await schema.fill('{"@context": ');
      await p.waitForTimeout(300);
      n0 = puts.length;
      if (await save.isEnabled()) await save.click();
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForTimeout(600);
      check(await schema.getAttribute('aria-invalid') === 'true' && puts.length === n0, 'invalid JSON blocks Save and ⌘S (no write)');
      await schema.fill(schemaBefore);
      await p.waitForTimeout(300);
      check(await save.isDisabled() || (await p.getByText(/Unsaved/).count()) === 0, 'restoring the schema leaves nothing unsaved');
      // Queue / Move to draft / Revert.
      const q = region.getByRole('button', { name: 'Queue to publish', exact: true });
      if (await q.count()) {
        await q.click();
        await p.getByText(/^Queued — /).waitFor();
        check((await rec('site-settings', site0.id)).publishStatus === 'queued_to_publish', 'Queue to publish queues site settings');
        const items = await menuItems();
        note(`queued site settings menu: ${JSON.stringify(items)}`);
        // r3: Revert straight from Queued.
        const rq = p.getByRole('button', { name: 'Revert to live version', exact: true });
        if (await rq.count()) {
          await rq.click();
          await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
          await p.waitForTimeout(2500);
          const rr = await rec('site-settings', site0.id);
          note(`site settings Revert from Queued: server ${rr.publishStatus}; handle ${JSON.stringify(rr.values.twitterHandle)}; header ${JSON.stringify(await liveState())}`);
          check(rr.publishStatus === 'published' && rr.values.twitterHandle === site0.liveValues?.twitterHandle, 'site settings: Revert from Queued ends published with the live values');
          // Re-create a draft so the original Move to draft / Revert path below still runs.
          await handle.fill('@qa_r3_again');
          await save.click(); await statusIs('Saved');
          if ((await rec('site-settings', site0.id)).publishStatus !== 'queued_to_publish') { await q.click(); await p.getByText(/^Queued — /).waitFor(); }
        } else note('no Revert offered while queued');
        await p.getByRole('button', { name: 'More publish options', exact: true }).click();
        await p.getByRole('menuitem', { name: 'Move to draft', exact: true }).click();
        await p.waitForTimeout(1000);
        check((await rec('site-settings', site0.id)).publishStatus === 'draft', 'Move to draft takes it out of the queue');
      } else fail('site settings offer no Queue to publish');
      const revert = p.getByRole('button', { name: 'Revert to live version', exact: true });
      if (await revert.count()) {
        await revert.click();
        await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
        await p.getByText('Live site is up to date', { exact: true }).waitFor();
        const r = await rec('site-settings', site0.id);
        check(r.publishStatus === 'published' && r.values.twitterHandle === site0.liveValues.twitterHandle && r.values.defaultMetaDescription === site0.liveValues.defaultMetaDescription && r.values.defaultOgImage === site0.liveValues.defaultOgImage, 'Revert to live restores every site field (text, image JSON) and the published status');
        check(await handle.inputValue() === (site0.liveValues.twitterHandle ?? ''), 'the form shows the reverted value');
      } else fail('site settings offer no Revert to live version');
      await p.screenshot({ path: `${out}/${env.tag}-settings-site.png` });
    });

    // 2. Page settings: a live page's SEO → Save (draft) → Queue → (promote?) → Move to draft → Revert.
    let target;
    await step('page', async () => {
      const pages = (await api('GET', `${col('page-settings')}?limit=100`)).data.records;
      target = pages.find(r => r.values.pageName === 'Terms' && r.publishStatus === 'published');
      originals.push(['page-settings', structuredClone(target)]);
      await p.getByRole('button', { name: 'Page', exact: true }).click();
      await p.getByRole('button', { name: /^Terms\b/ }).first().click();
      const region = p.getByRole('region', { name: 'Terms settings' });
      const meta = region.getByRole('textbox', { name: 'Meta title', exact: true });
      await meta.waitFor();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      check(await region.getByRole('button', { name: 'Queue to publish', exact: true }).count() === 0, 'a published, unchanged page offers no Queue action');
      const listLabels = await p.getByRole('region', { name: /pages/i }).first().innerText().catch(() => '');
      note(`page list: ${JSON.stringify(listLabels.replace(/\s+/g, ' ').slice(0, 300))}`);
      // Previews + fallbacks.
      const search = region.getByRole('figure', { name: 'Search result' });
      const social = region.getByRole('figure', { name: 'Social share' });
      await meta.fill('');
      await p.waitForTimeout(200);
      check((await search.innerText()).includes('Terms') && await meta.getAttribute('placeholder') === 'Terms', 'an empty meta title falls back to the page name (preview + placeholder)');
      const newTitle = `QA r3 terms ${stamp}`;
      await meta.fill(newTitle);
      await p.waitForTimeout(200);
      check((await search.innerText()).includes(newTitle) && (await social.innerText()).includes(newTitle), 'search and social previews follow the meta title');
      check(await p.getByText('Draft changes — live site unchanged', { exact: true }).count() === 1, 'the header says the live site is unchanged');
      // JSON-LD requires @type here too.
      const ld = region.getByRole('textbox', { name: 'JSON-LD', exact: true });
      await ld.fill('{"name": "untyped"}');
      await region.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(500);
      const ldMsg = (await region.innerText()).match(/[^\n]*@type[^\n]*/)?.[0];
      check(await ld.getAttribute('aria-invalid') === 'true' && Boolean(ldMsg) && (await rec('page-settings', target.id)).values.metaTitle === target.values.metaTitle, `page JSON-LD without @type is refused and nothing is saved (${ldMsg})`);
      await ld.fill('');
      // Guard on switching page.
      await p.getByRole('button', { name: /^Privacy\b/ }).first().click();
      const guard = p.getByRole('alertdialog');
      const guarded = await guard.waitFor({ timeout: 3000 }).then(() => true).catch(() => false);
      check(guarded, 'switching page with unsaved SEO asks first');
      if (guarded) await guard.getByRole('button', { name: 'Cancel', exact: true }).click();
      check(await meta.inputValue() === newTitle, 'Cancel keeps the page edit');
      // ⌘S from outside the form (focus on the page list).
      await p.getByRole('button', { name: /^Terms\b/ }).first().focus();
      const n = puts.length;
      await p.keyboard.press('ControlOrMeta+s');
      await statusIs('Saved');
      check(puts.length > n, '⌘/Ctrl+S saves the page with focus on the page list');
      const drafted = await rec('page-settings', target.id);
      check(drafted.publishStatus === 'draft' && drafted.values.metaTitle === newTitle, `Save stores a draft (${drafted.publishStatus})`);
      check((await pubOf('page-settings', target.id))?.values.metaTitle === target.values.metaTitle, 'the public route keeps the live meta title');
      const listEntry = await p.getByRole('button', { name: /^Terms\b/ }).first().innerText();
      note(`page list entry after save: ${JSON.stringify(listEntry.replace(/\s+/g, ' '))}`);
      await p.screenshot({ path: `${out}/${env.tag}-settings-page-draft.png` });
      await region.getByRole('button', { name: 'Queue to publish', exact: true }).click();
      await p.getByText(/^Queued — /).waitFor();
      check((await rec('page-settings', target.id)).publishStatus === 'queued_to_publish', 'Queue to publish queues the page');
      check((await pubOf('page-settings', target.id))?.values.metaTitle === target.values.metaTitle, 'queueing does not change the public route');
      const queue = (await api('GET', `${col('page-settings')}?limit=100`)).data.records.filter(r => r.publishStatus === 'queued_to_publish');
      if (queue.length === 1 && queue[0].id === target.id) {
        const pr = await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'page-settings' });
        check(pr.ok && (await pubOf('page-settings', target.id))?.values.metaTitle === newTitle, 'promoting page-settings shows the new title publicly');
      } else note(`promotion not attempted: page-settings queue also holds ${queue.filter(r => r.id !== target.id).map(r => r.values.pageName).join(', ')}`);
      await p.screenshot({ path: `${out}/${env.tag}-settings-page-queued.png` });
      note(`queued page menu: ${JSON.stringify(await menuItems())}`);
      await p.getByRole('button', { name: 'More publish options', exact: true }).click();
      await p.getByRole('menuitem', { name: 'Move to draft', exact: true }).click();
      await p.waitForTimeout(1000);
      check((await rec('page-settings', target.id)).publishStatus === 'draft', 'Move to draft takes the page out of the queue');
      await p.getByRole('button', { name: 'Revert to live version', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Revert to live', exact: true }).click();
      await p.getByText('Live site is up to date', { exact: true }).waitFor();
      const back = await rec('page-settings', target.id);
      check(back.publishStatus === 'published' && back.values.metaTitle === target.values.metaTitle && await meta.inputValue() === target.values.metaTitle, 'Revert restores the live SEO and the published status');
      // Browser reload with unsaved page edit.
      await meta.fill(`${target.values.metaTitle} unsaved`);
      const d0 = dialogs.length;
      await p.reload();
      await p.getByRole('grid').first().waitFor().catch(() => {});
      check(dialogs.length > d0, 'a browser reload with unsaved page SEO prompts (beforeunload)');
      check((await rec('page-settings', target.id)).values.metaTitle === target.values.metaTitle, 'the unsaved page edit was not stored');
    });

    // 3. Redirects: create, edit, duplicate source refused, delete.
    await step('redirects', async () => {
      await p.getByRole('navigation', { name: 'Site', exact: true }).getByRole('button', { name: 'Settings', exact: true }).click();
      await p.getByRole('navigation', { name: 'Site settings sections' }).getByRole('button', { name: 'Redirects', exact: true }).click();
      await p.getByRole('region', { name: 'Redirects' }).waitFor();
      const [resp] = await Promise.all([p.waitForResponse(r => r.url().endsWith('/collections/redirect-rules/records') && r.request().method() === 'POST'), p.getByRole('button', { name: /^New redirect$/ }).click()]);
      const rr = (await resp.json()).data; createdRedirects.push(rr.id);
      const src = p.getByRole('textbox', { name: 'Source path', exact: true });
      await src.waitFor();
      await src.fill(`/qa-r3-old-${stamp}`);
      await p.getByRole('textbox', { name: 'Target URL', exact: true }).fill('/blog');
      await p.getByRole('combobox', { name: 'Status code', exact: true }).click();
      await p.getByRole('option', { name: /^301/ }).first().click();
      await p.keyboard.press('ControlOrMeta+s');
      await p.waitForTimeout(1200);
      let stored = await rec('redirect-rules', rr.id);
      check(stored.values.sourcePath === `/qa-r3-old-${stamp}` && stored.values.targetUrl === '/blog' && String(stored.values.statusCode) === '301', `redirect created (${JSON.stringify(stored.values)})`);
      // r3 N6: permanent follows the code; the editor does not offer a contradicting toggle.
      check(stored.values.permanent === true, `N6: a 301 is stored permanent (${stored.values.permanent})`);
      const permSwitch = p.getByRole('switch', { name: 'Permanent', exact: true }).or(p.getByRole('checkbox', { name: 'Permanent', exact: true }));
      const permInfo = await permSwitch.count() ? { n: await permSwitch.count(), disabled: await permSwitch.first().isDisabled(), readonly: await permSwitch.first().getAttribute('aria-readonly') } : { n: 0 };
      const permText = (await p.getByRole('main').innerText()).match(/[^\n]*Permanent[^\n]*/g) || [];
      note(`N6 editor: Permanent control ${JSON.stringify(permInfo)}; lines ${JSON.stringify(permText.slice(0, 4))}`);
      check(permInfo.n === 0 || permInfo.disabled || permInfo.readonly === 'true', 'N6: Permanent cannot be toggled against the code');
      await p.getByRole('combobox', { name: 'Status code', exact: true }).click();
      await p.getByRole('option', { name: /^302/ }).first().click();
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1200);
      stored = await rec('redirect-rules', rr.id);
      check(String(stored.values.statusCode) === '302' && stored.values.permanent === false, `N6: switching to 302 stores permanent=false (${stored.values.permanent})`);
      const pubR = (await (await p.request.get(`${env.api}/api/content/redirects`)).json()).data.redirects.find(x => x.sourcePath === `/qa-r3-old-${stamp}`);
      check(pubR && pubR.statusCode === 302 && pubR.permanent === false, `N6: public redirects route agrees (${JSON.stringify(pubR)})`);
      await p.getByRole('combobox', { name: 'Status code', exact: true }).click();
      await p.getByRole('option', { name: /^301/ }).first().click();
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1000);
      await p.getByRole('textbox', { name: 'Target URL', exact: true }).fill('/blog/new-home');
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1200);
      stored = await rec('redirect-rules', rr.id);
      check(stored.values.targetUrl === '/blog/new-home', 'redirect edited');
      const backBtn = p.getByRole('button', { name: /^Back to/ }).first();
      if (await backBtn.isVisible().catch(() => false)) await backBtn.click();
      await p.waitForTimeout(400);
      note(`buttons before 2nd New: ${(await p.getByRole('region', { name: 'Redirects' }).getByRole('button').allInnerTexts()).filter(Boolean).slice(0, 8).join(' | ')}`);
      const [resp2] = await Promise.all([p.waitForResponse(r => r.url().endsWith('/collections/redirect-rules/records') && r.request().method() === 'POST', { timeout: 8000 }), p.getByRole('button', { name: /^New redirect$/ }).first().click()]);
      const rr2 = (await resp2.json()).data; createdRedirects.push(rr2.id);
      await src.waitFor();
      await src.fill(`/qa-r3-old-${stamp}`);
      await p.getByRole('textbox', { name: 'Target URL', exact: true }).fill('/elsewhere');
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1200);
      const msgs = [...await p.getByRole('alert').allInnerTexts(), ...await p.locator('[data-field-error]').allInnerTexts()].join(' | ');
      note(`duplicate source path save: ${JSON.stringify(msgs)}`);
      check(/unique|already/i.test(msgs) && (await rec('redirect-rules', rr2.id)).values.sourcePath !== `/qa-r3-old-${stamp}`, 'a duplicate source path is refused with a message and not stored');
      await p.screenshot({ path: `${out}/${env.tag}-settings-redirect-dup.png` });
      await p.getByRole('textbox', { name: 'Source path', exact: true }).fill(`/qa-r3-other-${stamp}`);
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1000);
      check((await rec('redirect-rules', rr2.id)).values.sourcePath === `/qa-r3-other-${stamp}`, 'fixing the source path saves');
      await p.locator('footer').getByRole('button', { name: 'Delete', exact: true }).click();
      await p.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
      await p.waitForTimeout(1200);
      const gone = await p.request.get(`${col('redirect-rules')}/${rr2.id}`, { headers });
      check(gone.status() === 404, `redirect deleted (GET ${gone.status()})`);
      // r3: a redirect saved without choosing a code.
      const bb = p.getByRole('button', { name: /^Back to/ }).first();
      if (await bb.isVisible().catch(() => false)) await bb.click();
      const [resp3] = await Promise.all([p.waitForResponse(r => r.url().endsWith('/collections/redirect-rules/records') && r.request().method() === 'POST', { timeout: 8000 }), p.getByRole('button', { name: /^New redirect$/ }).first().click()]);
      const rr3 = (await resp3.json()).data; createdRedirects.push(rr3.id);
      note(`new redirect defaults: ${JSON.stringify(rr3.values)}; code control shows ${JSON.stringify(await p.getByRole('combobox', { name: 'Status code', exact: true }).innerText().catch(() => '?'))}`);
      await src.fill(`/qa-r3-nocode-${stamp}`);
      await p.getByRole('textbox', { name: 'Target URL', exact: true }).fill('/blog');
      await p.getByRole('button', { name: 'Save', exact: true }).click();
      await p.waitForTimeout(1200);
      const s3 = await rec('redirect-rules', rr3.id);
      const pub3 = (await (await p.request.get(`${env.api}/api/content/redirects`)).json()).data.redirects.find(x => x.sourcePath === `/qa-r3-nocode-${stamp}`);
      note(`redirect saved without choosing a code: stored statusCode=${JSON.stringify(s3.values.statusCode)} permanent=${s3.values.permanent}; public ${JSON.stringify(pub3)}`);
      check(String(s3.values.statusCode ?? '') !== '' || s3.values.permanent === Boolean(pub3?.permanent), 'a redirect without a chosen code is not stored as temporary while served as permanent');
      if (await bb.isVisible().catch(() => false)) await bb.click();
      const heads = await p.getByRole('grid').first().getByRole('columnheader').allInnerTexts().catch(() => []);
      note(`redirects table columns: ${JSON.stringify(heads)}`);
      check(!heads.some(h => /permanent/i.test(h)), 'N6: no separate Permanent column in the table');
      await p.screenshot({ path: `${out}/${env.tag}-settings-redirects.png` });
    });
    return { log };
  } finally {
    for (const [c, before] of originals) {
      const cur = (await api('GET', `${col(c)}/${before.id}`).catch(() => ({}))).data;
      if (!cur) continue;
      const same = JSON.stringify(cur.values) === JSON.stringify(before.values) && cur.publishStatus === before.publishStatus;
      if (same) { log.push(`RESTORE ${c}: already original (${cur.publishStatus})`); continue; }
      const status = before.publishStatus === 'published' ? 'draft' : before.publishStatus;
      const r = await api('PUT', `${col(c)}/${before.id}`, { expectedModifiedAt: cur.modifiedAt, record: { ...cur, publishStatus: status, values: { ...before.values } } });
      log.push(`RESTORE ${c}: ok=${r.ok} status=${r.data?.publishStatus} (was ${before.publishStatus}); values equal=${JSON.stringify(r.data?.values) === JSON.stringify(before.values)}`);
    }
    for (const id of createdRedirects) await p.request.delete(`${col('redirect-rules')}/${id}`, { headers }).catch(() => {});
    await ctx.close();
  }
}
