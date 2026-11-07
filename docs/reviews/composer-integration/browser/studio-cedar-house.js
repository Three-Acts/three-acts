// Independent real-browser verification for Studio's typed references,
// Markdown and composed/multiple fields. Uses REST API-created copies of the
// seeded examples; only those copies are queued, published and deleted.
async page => {
  const env = Object.assign({ cms: 'http://127.0.0.1:5234', api: 'http://localhost:5235', tag: 'studio-composer' }, page.cmsAuditEnv || {});
  const out = env.out || '/Users/Craig/Developer/Projects/three-acts/output/playwright/composer-integration';
  const fs = await import('node:fs/promises');
  await fs.mkdir(out, { recursive: true });
  const ctx = await page.context().browser().newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await ctx.newPage();
  const log = [];
  const pass = m => log.push(`PASS ${m}`), fail = m => log.push(`FAIL ${m}`), note = m => log.push(`NOTE ${m}`);
  const check = (ok, m) => (ok ? pass(m) : fail(m));
  const col = id => `${env.api}/api/cms/collections/${id}/records`;
  const stamp = Date.now();
  const title = `QA Composer Cedar House ${stamp}`;
  const slug = `qa-composer-cedar-house-${stamp}`;
  const title2 = `QA Composer Open Table ${stamp}`;
  const slug2 = `qa-composer-open-table-${stamp}`;
  let headers, id, id2, uploadUrl;
  let deployRequests = 0;
  p.on('request', r => { if (/\/api\/deploy(?:\?|$)/.test(r.url())) deployRequests++; });
  await p.route('**/api/deploy**', route => route.abort());
  const api = async (method, url, data) => {
    const response = await p.request.fetch(url, { method, headers, data });
    let body = null;
    try { body = await response.json(); } catch { /* Keep status for empty responses. */ }
    return { status: response.status(), ok: response.ok(), body };
  };
  const records = async collection => (await api('GET', `${col(collection)}?limit=500`)).body.data.records;
  const record = async (collection, recordId) => (await api('GET', `${col(collection)}/${recordId}`)).body.data;
  const waitRecord = async (predicate, timeout = 12000) => {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const value = await record('case-studies', id);
      if (predicate(value)) return value;
      await p.waitForTimeout(150);
    }
    throw new Error('Timed out waiting for the case-study API value to persist.');
  };
  const waitSaved = async (timeout = 12000) => p.waitForFunction(
    () => [...document.querySelectorAll('[role="status"]')].some(el => el.textContent?.trim() === 'Saved'),
    null,
    { timeout }
  );
  const parseObject = value => { try { return typeof value === 'string' ? JSON.parse(value) : value; } catch { return null; } };
  const parseObjectList = value => {
    try {
      const items = JSON.parse(String(value ?? '[]'));
      return Array.isArray(items) ? items.map(parseObject).filter(Boolean) : [];
    } catch { return []; }
  };
  const navigateToCaseStudy = async recordTitle => {
    await p.getByRole('button', { name: /Case studies/ }).first().click();
    await p.getByRole('grid', { name: 'Case studies table' }).waitFor();
    await p.getByRole('searchbox', { name: 'Search records', exact: true }).fill(recordTitle);
    await p.waitForTimeout(250);
    await p.getByRole('gridcell', { name: recordTitle, exact: true }).click();
    await p.getByRole('textbox', { name: 'Project title', exact: true }).waitFor();
  };
  try {
    await p.goto(env.cms);
    const email = p.getByRole('textbox', { name: 'Email', exact: true });
    await Promise.race([email.waitFor().catch(() => {}), p.getByRole('grid').first().waitFor().catch(() => {})]);
    if (await email.isVisible().catch(() => false)) {
      await email.fill('qa-r3@example.test');
      await p.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await p.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await p.getByRole('grid').first().waitFor();
    headers = { Authorization: `Bearer ${await p.evaluate(() => JSON.parse(localStorage.getItem('three-acts:cms-session:v1')).session.token)}` };

    const seedRecords = await records('case-studies');
    const cedar = seedRecords.find(item => item.values.title === 'A calmer booking journey for Cedar House');
    const openTable = seedRecords.find(item => item.values.title === 'Helping neighbours find Open Table');
    check(Boolean(cedar && openTable), 'both Studio demo case studies are available through the local API');
    if (!cedar || !openTable) return { results: log };

    const testimonial = parseObject(cedar.values.testimonial);
    const results = parseObjectList(cedar.values.results);
    const clonedResults = results.map((item, index) => JSON.stringify({
      ...item,
      id: `qa-composer-${stamp}-result-${index + 1}`,
      values: { ...item.values }
    }));
    const clonedTestimonial = JSON.stringify({
      ...testimonial,
      id: `qa-composer-${stamp}-testimonial`,
      values: { ...testimonial.values }
    });
    const fixtureValues = {
      ...cedar.values,
      title,
      slug,
      story: `${cedar.values.story}\n\n## Browser verification\n\nThis Markdown preview shows **formatted evidence**.\n\n- First outcome\n- Second outcome\n\n<script>alert("not executable")</script>`,
      client: 'client-cedar-house',
      services: cedar.values.services,
      testimonial: clonedTestimonial,
      results: JSON.stringify(clonedResults)
    };
    const created = await api('POST', col('case-studies'), { values: fixtureValues });
    check(created.ok, `Cedar House case-study fixture created (${created.body?.error?.message ?? 'ok'})`);
    if (!created.ok) return { results: log };
    id = created.body.data.id;

    const openTableCreate = await api('POST', col('case-studies'), { values: { ...openTable.values, title: title2, slug: slug2 } });
    check(openTableCreate.ok, `second case-study fixture created for switch check (${openTableCreate.body?.error?.message ?? 'ok'})`);
    if (openTableCreate.ok) id2 = openTableCreate.body.data.id;

    // The server must reject missing reference targets even for an unpublished draft.
    const beforeInvalid = await record('case-studies', id);
    const invalidReference = await api('PUT', `${col('case-studies')}/${id}`, {
      expectedModifiedAt: beforeInvalid.modifiedAt,
      record: { ...beforeInvalid, values: { ...beforeInvalid.values, client: `missing-client-${stamp}` } }
    });
    const afterInvalid = await record('case-studies', id);
    note(`invalid client reference PUT: HTTP ${invalidReference.status} ${JSON.stringify(invalidReference.body?.error?.message)}`);
    check(!invalidReference.ok && /client|referenced record|missing/i.test(invalidReference.body?.error?.message ?? '') && afterInvalid.values.client === 'client-cedar-house', 'API rejects an unknown client ID without changing the saved reference');

    await navigateToCaseStudy(title);

    // Named target labels should be visible for the single and multiple ID references.
    const clientControl = p.getByRole('combobox', { name: 'Client', exact: true });
    await clientControl.waitFor();
    await clientControl.getByText('Cedar House Guest Lodge', { exact: true }).waitFor({ timeout: 8000 });
    const clientLabel = (await clientControl.innerText()).replace(/\s+/g, ' ').trim();
    const serviceControls = p.getByRole('combobox', { name: 'Services delivered', exact: true });
    const serviceLabels = await serviceControls.allInnerTexts();
    note(`named client=${JSON.stringify(clientLabel)}; service controls=${JSON.stringify(serviceLabels)}`);
    check(clientLabel.includes('Cedar House Guest Lodge'), 'Client ID reference resolves to the Cedar House name');
    check(await serviceControls.count() === 3 && serviceLabels.some(value => /Content strategy/.test(value)) && serviceLabels.some(value => /Website design and development/.test(value)) && serviceLabels.some(value => /Brand film/.test(value)), 'ordered Services delivered IDs resolve to service names');
    await serviceControls.first().click();
    await p.getByRole('listbox').waitFor({ timeout: 5000 });
    await p.getByRole('option').first().waitFor({ timeout: 5000 });
    const openOptions = await p.getByRole('option').allInnerTexts();
    note(`first service options omit sibling selections: ${JSON.stringify(openOptions)}`);
    check(openOptions.length > 0 && !openOptions.some(value => /Website design and development|Brand film/.test(value)), 'already-selected service IDs are hidden from the other item pickers');
    await serviceControls.first().press('Escape');
    await p.getByRole('listbox').waitFor({ state: 'detached', timeout: 5000 });

    // Markdown preview shares the exact source and safely skips raw HTML.
    const storySource = p.getByRole('textbox', { name: 'Project story', exact: true });
    const story = await storySource.inputValue();
    const storyPreview = p.locator('[data-markdown-preview]').first();
    await storyPreview.getByRole('heading', { name: 'Browser verification', exact: true }).waitFor({ timeout: 5000 });
    const previewEmphasis = await storyPreview.locator('strong').allInnerTexts();
    const previewListCount = await storyPreview.locator('li').count();
    note(`Markdown preview heading=${await storyPreview.locator('h2').count()} emphasis=${JSON.stringify(previewEmphasis)} listItems=${previewListCount}`);
    check(story.includes('## Browser verification') && await storyPreview.getByRole('heading', { name: 'Browser verification', exact: true }).count() === 1 && previewEmphasis.some(value => value.includes('formatted evidence')) && previewListCount >= 2, 'Project story renders its Markdown heading, emphasis and list');
    check(await storyPreview.locator('script').count() === 0 && await p.locator('script').filter({ hasText: 'not executable' }).count() === 0, 'raw HTML in the Markdown source does not create an executable script element');
    const finalStory = `${story}\n\n### Updated in browser\n\nThe local preview keeps this edit **bold**.`;
    await storySource.fill(finalStory);
    await waitSaved();
    const afterStory = await waitRecord(value => String(value.values.story).includes('Updated in browser'));
    check(String(afterStory.values.story).includes('**bold**'), 'Markdown source autosaves without losing its Markdown syntax');
    await p.locator('[data-markdown-preview]').first().getByRole('heading', { name: 'Updated in browser', exact: true }).waitFor();

    // Ordered multiple references: remove, add an omitted target, and reorder.
    await p.getByRole('button', { name: 'Remove item 3', exact: true }).click();
    await waitSaved();
    await waitRecord(value => JSON.parse(String(value.values.services)).join(',') === 'service-strategy,service-development');
    await p.getByRole('button', { name: 'Add Services delivered', exact: true }).click();
    await waitSaved();
    const newServiceControl = p.getByRole('combobox', { name: 'Services delivered', exact: true }).last();
    await newServiceControl.click();
    await p.getByRole('listbox').waitFor({ timeout: 5000 });
    const serviceOptions = p.getByRole('option', { name: /^Brand film\s+Published$/ });
    await serviceOptions.waitFor();
    await serviceOptions.click();
    await waitSaved();
    await waitRecord(value => JSON.parse(String(value.values.services)).length === 3 && JSON.parse(String(value.values.services))[2] === 'service-film');
    await p.getByRole('button', { name: 'Move Services delivered item 3 up', exact: true }).click();
    await waitSaved();
    let current = await waitRecord(value => JSON.parse(String(value.values.services)).length === 3 && JSON.parse(String(value.values.services))[1] === 'service-film');
    note(`Services delivered after add/reorder=${JSON.stringify(JSON.parse(String(current.values.services)))}`);
    check(JSON.parse(String(current.values.services)).join(',') === 'service-strategy,service-film,service-development', 'multiple reference add and reorder persists the selected service IDs in order');

    // Results are repeated objects. Their IDs must move with their values and persist.
    const originalResultObjects = parseObjectList((await record('case-studies', id)).values.results);
    const originalIds = originalResultObjects.map(item => item.id);
    await p.getByRole('button', { name: 'Add Project results', exact: true }).click();
    const third = p.getByRole('group', { name: 'Project results 3' });
    await third.waitFor();
    await third.getByRole('textbox', { name: 'Result', exact: true }).fill('More direct bookings');
    await third.getByRole('textbox', { name: 'Measured improvement (%)', exact: true }).fill('24');
    await third.getByRole('textbox', { name: 'Context', exact: true }).fill('First eight weeks after launch.');
    await waitSaved();
    let resultObjects = parseObjectList((await record('case-studies', id)).values.results);
    const addedId = resultObjects[2]?.id;
    note(`result IDs after adding item: ${JSON.stringify(resultObjects.map(item => item.id))}`);
    check(resultObjects.length === 3 && originalIds.every(objectId => resultObjects.some(item => item.id === objectId)) && Boolean(addedId) && !originalIds.includes(addedId), 'adding a result preserves existing object identities and creates one new stable ID');

    await p.getByRole('button', { name: 'Move Project results item 3 up', exact: true }).click();
    await waitSaved();
    resultObjects = parseObjectList((await record('case-studies', id)).values.results);
    check(resultObjects.map(item => item.id).join(',') === `${originalIds[0]},${addedId},${originalIds[1]}`, 'reordering results moves object identities with their values');
    await p.getByRole('group', { name: 'Project results 2' }).getByRole('button', { name: 'Remove item 2', exact: true }).click();
    await waitSaved();
    resultObjects = parseObjectList((await record('case-studies', id)).values.results);
    check(resultObjects.length === 2 && resultObjects[0].id === originalIds[0] && resultObjects[1].id === originalIds[1], 'removing a result preserves the stable IDs of the remaining objects');

    // Nested testimonial fields and portrait upload/alt text.
    const testimonialGroup = p.getByRole('group', { name: 'Client testimonial' });
    await testimonialGroup.getByRole('textbox', { name: 'Name', exact: true }).fill('Nandi Jacobs, verified');
    await testimonialGroup.getByRole('textbox', { name: 'Role', exact: true }).fill('Guest experience lead');
    const quote = testimonialGroup.getByRole('textbox', { name: 'Quote', exact: true });
    await quote.fill('## A calmer arrival\n\nThe team now answers questions **before guests call**.');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="#346"></rect><circle cx="16" cy="12" r="7" fill="#eba"></circle></svg>`;
    const portrait = testimonialGroup.locator('input[type="file"]').first();
    await portrait.setInputFiles({ name: `qa-composer-portrait-${stamp}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    const uploadStatus = p.getByRole('status').filter({ hasText: 'Uploading' });
    await uploadStatus.waitFor({ timeout: 8000 }).catch(() => {});
    const alt = testimonialGroup.locator('[data-asset-alt-text]');
    await alt.waitFor({ timeout: 12000 });
    await alt.fill('Nandi Jacobs at the Cedar House front desk');
    await waitSaved();
    let savedTestimonial = parseObject((await record('case-studies', id)).values.testimonial);
    let portraitValue = parseObject(savedTestimonial?.values?.portrait);
    uploadUrl = portraitValue?.src;
    note(`nested testimonial=${JSON.stringify({ id: savedTestimonial?.id, name: savedTestimonial?.values?.name, role: savedTestimonial?.values?.role, quote: savedTestimonial?.values?.quote, portrait: portraitValue })}`);
    check(savedTestimonial?.id === `qa-composer-${stamp}-testimonial` && savedTestimonial.values.name === 'Nandi Jacobs, verified' && savedTestimonial.values.role === 'Guest experience lead' && String(savedTestimonial.values.quote).includes('**before guests call**'), 'nested testimonial text and Markdown persist under its stable object ID');
    check(Boolean(portraitValue?.src) && portraitValue?.alt === 'Nandi Jacobs at the Cedar House front desk' && portraitValue?.fileName === `qa-composer-portrait-${stamp}.svg`, 'nested portrait upload persists its path, filename and alt text');

    // Required relationships are field-level errors when queueing an incomplete draft.
    await clientControl.click();
    await p.getByRole('option', { name: /^Select client/i }).click();
    await storySource.fill('');
    for (let count = await p.getByRole('combobox', { name: 'Services delivered', exact: true }).count(); count > 0; count--) {
      await p.getByRole('group', { name: `Services delivered ${count}` }).getByRole('button', { name: `Remove item ${count}`, exact: true }).click();
    }
    await waitSaved();
    await p.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    const queueIssue = p.getByRole('alert').filter({ hasText: /Can't queue/ });
    await queueIssue.waitFor({ timeout: 10000 });
    const queueText = await queueIssue.innerText();
    const inlineErrors = await p.locator('[data-field-error]').allInnerTexts();
    note(`required-reference queue error=${JSON.stringify(queueText)} inline=${JSON.stringify(inlineErrors)}`);
    check(/Project story/.test(queueText) && /Client/.test(queueText) && /Services delivered/.test(queueText) && inlineErrors.some(item => /Project story/.test(item)) && inlineErrors.some(item => /Client/.test(item)) && inlineErrors.some(item => /Services delivered/.test(item)), 'queueing reports required Markdown story, Client and Services delivered errors inline');
    check((await record('case-studies', id)).publishStatus !== 'queued_to_publish', 'required-reference refusal leaves the case study out of the queue');

    // Restore valid references, exercise a reference replacement, and continue to publication.
    await storySource.fill(finalStory);
    await clientControl.click();
    await p.getByRole('option', { name: /^Cedar House Guest Lodge\s+Published$/ }).click();
    await p.getByRole('button', { name: 'Add Services delivered', exact: true }).click();
    await p.getByRole('combobox', { name: 'Services delivered', exact: true }).last().click();
    await p.getByRole('option', { name: /^Content strategy\s+Published$/ }).click();
    await waitSaved();
    current = await record('case-studies', id);
    check(current.values.client === 'client-cedar-house' && JSON.parse(String(current.values.services)).length === 1, 'the named client can be restored and a named service selected after validation refusal');

    // Reload must reopen the persisted relationships, Markdown and composed values.
    await p.getByRole('button', { name: 'Back to table', exact: true }).click();
    await p.getByRole('grid', { name: 'Case studies table' }).waitFor();
    await p.reload(); await p.getByRole('grid').first().waitFor();
    await navigateToCaseStudy(title);
    current = await record('case-studies', id);
    await p.locator('[data-markdown-preview]').first().getByRole('heading', { name: 'Updated in browser', exact: true }).waitFor({ timeout: 8000 });
    savedTestimonial = parseObject(current.values.testimonial);
    portraitValue = parseObject(savedTestimonial?.values?.portrait);
    resultObjects = parseObjectList(current.values.results);
    check(String(current.values.story).includes('### Updated in browser') && await p.locator('[data-markdown-preview]').first().getByRole('heading', { name: 'Updated in browser', exact: true }).count() === 1, 'Markdown source and rendered preview persist after reload');
    check(JSON.parse(String(current.values.services)).join(',') === 'service-strategy', 'service ID order persists after the final reference restore and reload');
    check(savedTestimonial?.values?.name === 'Nandi Jacobs, verified' && parseObject(savedTestimonial.values.portrait)?.alt === 'Nandi Jacobs at the Cedar House front desk', 'nested testimonial text and portrait alt persist after reload');
    check(resultObjects.length === 2 && resultObjects.map(item => item.id).join(',') === originalIds.join(','), 'result removal and remaining object identities persist after reload');

    // Queue through the editor, then promote only this isolated fixture via the local API.
    await p.getByRole('button', { name: 'Queue to publish', exact: true }).click();
    await p.getByText(/^Queued — /).waitFor({ timeout: 10000 });
    const queued = (await records('case-studies')).filter(item => item.publishStatus === 'queued_to_publish');
    note(`case-studies queue before scoped publish=${JSON.stringify(queued.map(item => item.id))}`);
    const queueIsFixtureOnly = queued.length === 1 && queued[0].id === id;
    check(queueIsFixtureOnly, 'case-studies queue contains only the review fixture before local API promotion');
    if (queueIsFixtureOnly) {
      const published = await api('POST', `${env.api}/api/cms/publish`, { collectionId: 'case-studies' });
      const publicList = await api('GET', `${env.api}/api/content/collections/case-studies/records?limit=500`);
      note(`public list response=${JSON.stringify({ status: publicList.status, error: publicList.body?.error })}`);
      const live = publicList.body?.data?.records?.find(item => item.id === id);
      const afterPublish = await record('case-studies', id);
      note(`scoped publish=${JSON.stringify(published.body?.data)} public fixture=${Boolean(live)} live snapshot matches=${JSON.stringify(afterPublish.liveValues) === JSON.stringify(afterPublish.values)}`);
      check(published.ok && published.body?.data?.published === 1 && afterPublish.publishStatus === 'published' && Boolean(live), 'local collection-scoped API promotion publishes only the fixture');
      check(JSON.stringify(afterPublish.liveValues) === JSON.stringify(afterPublish.values) && String(live.values.story).includes('### Updated in browser'), 'published snapshot and public route contain the saved Markdown');
    }
    check(deployRequests === 0, `no /api/deploy request was made (${deployRequests})`);
    await p.screenshot({ path: `${out}/${env.tag}-cedar-house-published.png` });
    return { results: log };
  } catch (error) {
    fail(`browser workflow threw: ${String(error.message || error).split('\n')[0]}`);
    await p.screenshot({ path: `${out}/${env.tag}-error.png` }).catch(() => {});
    return { results: log };
  } finally {
    // These are our copies only; never delete the shared Cedar House/Open Table seeds.
    if (headers && id2) await p.request.delete(`${col('case-studies')}/${id2}`, { headers }).catch(() => {});
    if (headers && id) await p.request.delete(`${col('case-studies')}/${id}`, { headers }).catch(() => {});
    if (uploadUrl) note(`uploaded local asset path (store isolated and disposable): ${uploadUrl}`);
    await ctx.close();
  }
}
