import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';

const base = process.env.CMS_URL ?? 'http://localhost:5228';
const out = resolve(process.env.CMS_AUDIT_OUT ?? 'output/playwright/cms-design-refinement/interface');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL ?? 'chrome', headless: true });
try {
  for (const [name, viewport, media] of [
    ['wide', { width: 1920, height: 1080 }, {}],
    ['desktop', { width: 1440, height: 1000 }, {}],
    ['mobile', { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['zoom200', { width: 720, height: 500 }, { deviceScaleFactor: 2 }],
  ]) {
    const context = await browser.newContext({ viewport, ...media, reducedMotion: process.env.REDUCED_MOTION ?? 'no-preference', forcedColors: process.env.FORCED_COLORS === 'active' ? 'active' : 'none' });
    const page = await context.newPage();
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `${out}/${name}-initial.png`, fullPage: false });
    const email = page.getByRole('textbox', { name: 'Email', exact: true });
    if (await email.isVisible().catch(() => false)) {
      await email.fill(process.env.CMS_AUDIT_EMAIL ?? 'qa-r3@example.test');
      await page.getByRole('textbox', { name: 'Password', exact: true }).fill(process.env.CMS_AUDIT_PASSWORD ?? 'qa');
      await page.getByRole('button', { name: 'Log in', exact: true }).click();
    }
    await page.getByRole('grid').first().waitFor({ timeout: 15000 }).catch(() => {});
    await page.screenshot({ path: `${out}/${name}-table.png`, fullPage: false });
    const firstCell = page.getByRole('gridcell').first();
    if (await firstCell.isVisible().catch(() => false)) {
      await firstCell.click();
      await page.locator('.ProseMirror[contenteditable=true]').waitFor({ timeout: 15000 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${out}/${name}-record.png`, fullPage: false });
      const body = page.getByRole('textbox', { name: 'Body', exact: true });
      if (await body.isVisible().catch(() => false)) {
        await body.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${out}/${name}-body.png`, fullPage: false });
      }
    }
    const result = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      document: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
      headings: [...document.querySelectorAll('h1,h2,h3')].map((el) => ({ text: el.innerText, tag: el.tagName })),
      typography: [...document.querySelectorAll('nav button, header button, input, textarea, [role=combobox], [role=gridcell], .ProseMirror')].filter((el) => { const r=el.getBoundingClientRect(); return r.width && r.height; }).slice(0, 50).map((el) => { const s=getComputedStyle(el), r=el.getBoundingClientRect(); return { role:el.getAttribute('role') || el.tagName.toLowerCase(), text:(el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0,60), fontSize:s.fontSize, lineHeight:s.lineHeight, box:{x:r.x,y:r.y,w:r.width,h:r.height} }; }),
      buttons: [...document.querySelectorAll('button')].map((el) => ({ text: el.innerText.trim(), aria: el.getAttribute('aria-label'), pressed:el.getAttribute('aria-pressed'), selected:el.getAttribute('aria-selected'), styles:(()=>{const s=getComputedStyle(el);return {color:s.color,background:s.backgroundColor,outline:s.outline,border:s.borderColor}})(), box: (() => { const r=el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })() })).slice(0, 80),
    }));
    console.log(`${name}: ${JSON.stringify(result)}`);
    await context.close();
  }
} finally { await browser.close(); }
