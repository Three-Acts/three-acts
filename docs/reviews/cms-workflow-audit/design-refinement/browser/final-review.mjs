import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.env.CMS_URL ?? 'http://localhost:5228';
const out = resolve(process.env.CMS_AUDIT_OUT ?? 'output/playwright/cms-design-refinement/interface');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];
try {
  for (const [name, viewport, opts] of [
    ['desktop1440', { width: 1440, height: 1000 }, {}],
    ['desktop1920', { width: 1920, height: 1080 }, {}],
    ['mobile390', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['compact720', { width: 720, height: 500 }, { deviceScaleFactor: 2 }],
  ]) {
    const context = await browser.newContext({ viewport, ...opts });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const email = page.getByRole('textbox', { name: 'Email', exact: true });
    if (await email.isVisible().catch(() => false)) {
      await email.fill(`design-refine-${name}@example.test`);
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid').first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}-table.jpg`, type: 'jpeg', quality: 68, fullPage: false });
    const table = await page.evaluate(() => ({
      viewport: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio },
      doc: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
      headers: [...document.querySelectorAll('[role=columnheader]')].filter(e => e.getBoundingClientRect().width).map(e => ({ text: e.innerText.trim(), x: Math.round(e.getBoundingClientRect().x), w: Math.round(e.getBoundingClientRect().width) })),
      nav: [...document.querySelectorAll('header button')].map(e => ({ text: e.innerText.trim(), h: Math.round(e.getBoundingClientRect().height), fs: getComputedStyle(e).fontSize })),
      live: [...document.querySelectorAll('*')].filter(e => e.childElementCount === 0 && /LIVE/.test(e.innerText || '')).slice(0, 4).map(e => ({ text: e.innerText, box: (()=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})() }))
    }));
    const trigger = page.getByRole('button', { name: 'Publish site', exact: true });
    const triggerId = await trigger.getAttribute('id');
    const triggerBefore = await trigger.boundingBox();
    await trigger.click();
    await page.waitForTimeout(300);
    const publish = await page.locator('[role=dialog]').first().evaluate(e => ({
      box: (()=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})(),
      text: e.innerText.slice(0, 900),
      buttons: [...e.querySelectorAll('button')].map(b => b.innerText.trim())
    }));
    await page.screenshot({ path: `${out}/${name}-publish.jpg`, type: 'jpeg', quality: 68, fullPage: false });
    await page.keyboard.press('Escape');
    await page.locator('[role=dialog]').waitFor({ state: 'hidden', timeout: 1500 });
    await page.waitForFunction(id => document.activeElement?.id === id, triggerId, { timeout: 1500 });
    const focusRestored = await trigger.evaluate(e => document.activeElement === e);
    await trigger.click();
    await page.waitForTimeout(150);
    await page.mouse.click(2, Math.min(80, viewport.height - 1));
    await page.waitForTimeout(200);
    const outsideClosed = await page.locator('[role=dialog]').count() === 0;
    await page.getByRole('gridcell', { name: 'Case study: a two-location specialty coffee roastery', exact: true }).click();
    await page.waitForTimeout(350);
    const editorScreenshot = `${out}/${name}-editor.jpg`;
    await page.screenshot({ path: editorScreenshot, type: 'jpeg', quality: 68, fullPage: false });
    const editor = await page.evaluate(() => {
      const box = e => { const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}; };
      const fields = [...document.querySelectorAll('input,textarea,.ProseMirror')].filter(e=>{const r=e.getBoundingClientRect();return r.width>50&&r.height>10}).map(e=>({tag:e.tagName, label:e.getAttribute('aria-label')||e.labels?.[0]?.innerText||e.getAttribute('data-placeholder')||'', fs:getComputedStyle(e).fontSize, box:box(e)}));
      const images = [...document.querySelectorAll('img')].filter(e=>e.getBoundingClientRect().width>30).map(e=>({alt:e.alt,natural:{w:e.naturalWidth,h:e.naturalHeight},box:box(e),fit:getComputedStyle(e).objectFit, parent:box(e.parentElement)}));
      const title = [...document.querySelectorAll('h2')].find(e=>e.innerText.includes('Case study'));
      const fixed = [...document.querySelectorAll('*')].filter(e=>e.childElementCount===0 && /LIVE/.test(e.innerText||'')).slice(0,5).map(e=>({text:e.innerText,box:box(e)}));
      const ref = [...document.querySelectorAll('[role=combobox]')].map(e=>({text:e.innerText,box:box(e),color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderColor}));
      const del = [...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')==='Delete cover image');
      return {doc:{scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth},title:title?{text:title.innerText,box:box(title)}:null,fields,images,fixed,ref,delete:del?{text:del.innerText,fg:getComputedStyle(del).color,bg:getComputedStyle(del).backgroundColor,box:box(del)}:null};
    });
    const author = page.getByRole('combobox', { name: 'Author', exact: true });
    let reference = {};
    if (await author.count()) {
      await author.click(); await page.waitForTimeout(250);
      reference.options = await page.getByRole('option').allInnerTexts();
      reference.shown = await page.getByRole('option').evaluateAll(es=>es.map(e=>({text:e.innerText,selected:e.getAttribute('aria-selected'),bg:getComputedStyle(e).backgroundColor,fg:getComputedStyle(e).color,box:(()=>{const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}})()})));
      await page.screenshot({path:`${out}/${name}-references.jpg`,type:'jpeg',quality:68,fullPage:false});
      await page.keyboard.press('Escape');
    }
    await context.close();
    results.push({name,table,publish:{triggerBefore,panel:publish,focusRestored,outsideClosed},editor,reference,errors});
  }
  await writeFile(`${out}/final-review.json`, JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
} finally { await browser.close(); }
