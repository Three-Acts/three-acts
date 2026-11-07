import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const cms = process.env.CMS_URL ?? 'http://localhost:5208';
const out = process.env.INTERFACE_OUT ?? 'output/playwright/cms-audit-r3/interface/candidate-1/a11y';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const scans = [];
async function signIn(page) {
  await page.goto(cms);
  const email = page.getByRole('textbox', { name: 'Email', exact: true });
  if (await email.isVisible().catch(() => false)) {
    await email.fill('ux-axe@example.test');
    await page.getByRole('textbox', { name: 'Password', exact: true }).fill('qa');
    await page.getByRole('button', { name: 'Log in', exact: true }).click();
  }
  await page.getByRole('grid').first().waitFor();
}
async function scan(page, name) {
  await page.waitForTimeout(250);
  await page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.3/axe.min.js' });
  const result = await page.evaluate(async () => {
    const a = await axe.run(document);
    return { violations: a.violations.map(v => ({ id:v.id, impact:v.impact, help:v.help, nodes:v.nodes.map(n => ({ target:n.target, summary:n.failureSummary?.slice(0,400) })) })), passes:a.passes.length, incomplete:a.incomplete.map(v => ({id:v.id, nodes:v.nodes.length})) };
  });
  scans.push({ name, ...result });
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
  console.log(`${name}: ${result.violations.length} violations / ${result.passes} passes / ${result.incomplete.length} incomplete`);
}
try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const dp = await desktop.newPage();
  await signIn(dp);
  await scan(dp, 'desktop-table');
  await dp.getByRole('gridcell', { name: 'Case study: a two-location specialty coffee roastery', exact: true }).click();
  await dp.waitForTimeout(300);
  await scan(dp, 'desktop-editor');
  await desktop.close();
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await mobile.newPage();
  await signIn(mp);
  await scan(mp, 'mobile-table');
  await mp.getByRole('gridcell', { name: 'Case study: a two-location specialty coffee roastery', exact: true }).click();
  await mp.waitForTimeout(300);
  await scan(mp, 'mobile-editor');
  await mobile.close();
  await writeFile(`${out}/axe-summary.json`, `${JSON.stringify(scans,null,2)}\n`);
} finally { await browser.close(); }
