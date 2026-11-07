import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const cms = process.env.CMS_URL ?? 'http://127.0.0.1:5240';
const web = process.env.WEB_URL ?? 'http://127.0.0.1:5242';
const out = 'output/playwright/composer-integration/interface';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const evidence = {};
  for (const [name, viewport, extra] of [
    ['desktop1440', { width: 1440, height: 1000 }, {}],
    ['mobile390', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ]) {
    const context = await browser.newContext({ viewport, ...extra });
    const page = await context.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(cms, { waitUntil: 'domcontentloaded' });
    const email = page.getByRole('textbox', { name: 'Email', exact: true });
    if (await email.isVisible().catch(() => false)) {
      await email.fill(`composer-interface-${name}@example.test`);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(400);
    const collection = page.getByRole('button', { name: /Case studies/ }).first();
    if (await collection.isVisible().catch(()=>false)) { await collection.click(); }
    else { await page.getByRole('combobox').first().click(); await page.waitForTimeout(150); await page.getByRole('option',{name:/Case studies/}).click(); }
    await page.waitForTimeout(350);
    const row = page.getByRole('gridcell', { name: 'A calmer booking journey for Cedar House', exact: true });
    await row.click(); await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}-composer-top.jpg`, type: 'jpeg', quality: 72, fullPage: false });
    const top = await page.evaluate(() => {
      const box = e => {const r=e.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
      const visible = e => {const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
      const controls = [...document.querySelectorAll('input,textarea,[role=combobox],button')].filter(visible).map(e=>({role:e.getAttribute('role')||e.tagName.toLowerCase(),label:e.getAttribute('aria-label')||e.labels?.[0]?.innerText||e.innerText?.trim().slice(0,45)||e.getAttribute('placeholder')||'',font:getComputedStyle(e).fontSize,box:box(e)}));
      const ref = [...document.querySelectorAll('[role=combobox]')].map(e=>({text:e.innerText,box:box(e),bg:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderColor}));
      const logo = [...document.querySelectorAll('header svg')].map(e=>({aria:e.getAttribute('aria-label'),box:box(e),color:getComputedStyle(e).color,paths:[...e.querySelectorAll('path')].length,fill:[...e.querySelectorAll('path')].map(p=>p.getAttribute('fill'))}));
      return {viewport:{w:innerWidth,h:innerHeight},doc:{w:document.documentElement.scrollWidth,c:document.documentElement.clientWidth},h1:[...document.querySelectorAll('h1')].map(e=>e.innerText),controls:controls.slice(-55),references:ref,logos:logo};
    });
    const textFields = await page.getByRole('textbox').evaluateAll(es=>es.map(e=>({label:e.getAttribute('aria-label')||e.labels?.[0]?.innerText||'',placeholder:e.getAttribute('placeholder')||'',text:(e.value||'').slice(0,100)})));
    const bodyBox = page.locator('[data-markdown-preview]').first();
    if (await bodyBox.count()) await bodyBox.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/${name}-markdown.jpg`, type: 'jpeg', quality: 72, fullPage: false });
    const markdown = await page.evaluate(() => {
      const box=e=>{const r=e.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}};
      const previews=[...document.querySelectorAll('[data-markdown-preview]')].map(e=>({box:box(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,tables:[...e.querySelectorAll('table')].map(t=>({box:box(t),scrollWidth:t.scrollWidth,clientWidth:t.clientWidth}))}));
      const ta=[...document.querySelectorAll('textarea')].map(e=>({label:e.labels?.[0]?.innerText||'',font:getComputedStyle(e).fontSize,box:box(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth}));
      return{doc:{w:document.documentElement.scrollWidth,c:document.documentElement.clientWidth},previews,ta};
    });
    const refs=page.getByRole('combobox');
    let choices=[];
    const servicesRef=page.getByRole('combobox',{name:'Services delivered'}).first();
    if(await servicesRef.count()) { await servicesRef.scrollIntoViewIfNeeded(); await servicesRef.click(); await page.waitForTimeout(200); choices=await page.getByRole('option').allInnerTexts(); await page.screenshot({path:`${out}/${name}-services-menu.jpg`,type:'jpeg',quality:72,fullPage:false}); await page.keyboard.press('Escape'); }
    const resultsLabel=page.getByText('Project results',{exact:true}).first();
    if(await resultsLabel.count()) await resultsLabel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    await page.screenshot({path:`${out}/${name}-nested-results.jpg`,type:'jpeg',quality:72,fullPage:false});
    const composition=await page.evaluate(()=>({buttons:[...document.querySelectorAll('button')].filter(e=>/Add (Services delivered|Project results)|Remove item|Move (Services delivered|Project results)/.test(e.getAttribute('aria-label')||e.innerText||'')).map(e=>({text:e.innerText.trim(),aria:e.getAttribute('aria-label'),disabled:e.disabled,box:(()=>{const r=e.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}})()})),fieldsets:[...document.querySelectorAll('fieldset')].filter(e=>e.querySelector('legend')?.innerText.includes('Project results')||e.querySelector('legend')?.innerText.includes('Client testimonial')).map(e=>({legend:e.querySelector('legend')?.innerText,box:(()=>{const r=e.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}})(),disabled:e.disabled}))}));
    evidence[name]={top,textFields,markdown,choices,composition,errors};
    await context.close();
  }
  for(const [name,viewport,extra] of [['desktop1440',{width:1440,height:900},{}],['mobile390',{width:390,height:844},{isMobile:true,hasTouch:true,deviceScaleFactor:2}]]){
    const context=await browser.newContext({viewport,...extra}),page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(web,{waitUntil:'networkidle'});await page.screenshot({path:`${out}/web-${name}.jpg`,type:'jpeg',quality:72,fullPage:false});const brand=await page.evaluate(()=>({doc:{w:document.documentElement.scrollWidth,c:document.documentElement.clientWidth},svg:[...document.querySelectorAll('svg[viewBox="0 0 230 87"]')].map(e=>({box:(()=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}})(),color:getComputedStyle(e).color,ariaHidden:e.getAttribute('aria-hidden'),paths:e.querySelectorAll('path').length,fills:[...e.querySelectorAll('path')].map(p=>p.getAttribute('fill'))}))}));evidence[`web-${name}`]={...brand,errors};await context.close();
  }
  await writeFile(`${out}/summary.json`,JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence,null,2));
} finally { await browser.close(); }
