import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const cms = process.env.CMS_URL ?? "http://localhost:5204";
const api = process.env.API_URL ?? "http://localhost:5205";
const out = process.env.CONTROLS_OUT ?? "output/playwright/cms-audit-r3/controls";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];
let fixtureId;
let headers;
const check = (condition, name, evidence = "") => {
  results.push({ result: condition ? "PASS" : "FAIL", name, evidence });
  if (!condition) throw new Error(`${name}${evidence ? ` (${evidence})` : ""}`);
};
const signIn = async (page) => {
  await page.goto(cms);
  const email = page.getByRole("textbox", { name: "Email", exact: true });
  if (await email.isVisible().catch(() => false)) {
    await email.fill("controls-r3@example.test");
    await page.getByRole("textbox", { name: "Password", exact: true }).fill("local");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  }
  await page.getByRole("button", { name: /^Publish site/ }).waitFor({ timeout: 15000 });
};
const svg = (name, fill) => ({
  name,
  mimeType: "image/svg+xml",
  buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="${fill}"/></svg>`)
});
const pageContext = async (options = {}) => {
  const context = await browser.newContext(options);
  return { context, page: await context.newPage() };
};

try {
  const { context, page } = await pageContext({ viewport: { width: 1440, height: 1000 } });
  await signIn(page);
  headers = { Authorization: `Bearer ${await page.evaluate(() => JSON.parse(localStorage.getItem("three-acts:cms-session:v1")).session.token)}` };
  const stamp = Date.now();
  const records = `${api}/api/cms/collections/articles/records`;
  const response = await page.request.post(records, { headers, data: { values: {
    title: `Controls r3 ${stamp}`, slug: `controls-r3-${stamp}`, excerpt: "Isolated browser fixture.", body: "Link target text for decoration."
  } } });
  const created = await response.json();
  fixtureId = created.data.id;
  if (!response.ok() || !fixtureId) throw new Error(`Fixture create failed: ${response.status()}`);

  await page.reload();
  await page.getByRole("button", { name: /^Publish site/ }).waitFor();
  await page.getByRole("searchbox").first().fill(`Controls r3 ${stamp}`);
  await page.getByRole("gridcell", { name: `Controls r3 ${stamp}`, exact: true }).click();

  // Exercise the native chooser on the empty dropzone, then the labelled Replace action.
  const browse = page.getByRole("button", { name: "Browse files", exact: true });
  const [uploadChooser] = await Promise.all([page.waitForEvent("filechooser"), browse.click()]);
  await uploadChooser.setFiles(svg(`controls-${stamp}.svg`, "#236"));
  const alt = page.locator("[data-asset-alt-text]");
  await alt.waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.activeElement?.matches("[data-asset-alt-text]"));
  check(await alt.evaluate((el) => document.activeElement === el), "Upload focuses Alt text");
  await page.screenshot({ path: `${out}/upload-alt-focus.png` });

  const replaceInput = page.locator(`input[type=file][id$="coverImage"]`).first();
  const replaceLabel = page.locator("label").filter({ has: replaceInput });
  const [replaceChooser] = await Promise.all([page.waitForEvent("filechooser"), replaceLabel.click()]);
  await replaceChooser.setFiles(svg(`controls-replaced-${stamp}.svg`, "#362"));
  const replacementAlt = page.locator("[data-asset-alt-text]");
  await page.waitForFunction(() => document.activeElement?.matches("[data-asset-alt-text]") && document.activeElement?.getAttribute("value") !== null).catch(() => {});
  await page.getByRole("textbox", { name: `Alt text for controls-replaced-${stamp}.svg` }).waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.activeElement?.matches("[data-asset-alt-text]"));
  check(await replacementAlt.evaluate((el) => document.activeElement === el), "Replace focuses new Alt text");
  await page.screenshot({ path: `${out}/replace-alt-focus.png` });

  await page.getByRole("button", { name: "Delete cover image", exact: true }).click();
  await page.getByRole("button", { name: "Browse files", exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent?.includes("Browse files"));
  check(await page.getByRole("button", { name: "Browse files", exact: true }).evaluate((el) => document.activeElement === el), "Delete focuses Browse files");

  const body = page.locator('.ProseMirror[contenteditable="true"]');
  await body.focus();
  await body.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const start = node.data.indexOf("target");
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, start + 6);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      break;
    }
  });
  await page.keyboard.press("Meta+k");
  const decoration = page.locator(".cms-link-selection");
  await decoration.waitFor();
  const painted = await decoration.evaluate((el) => getComputedStyle(el).backgroundColor);
  check(await decoration.textContent() === "target" && painted !== "rgba(0, 0, 0, 0)", "Link popover decorates saved selection", painted);
  await page.screenshot({ path: `${out}/link-selection-open.png` });
  await page.getByRole("textbox", { name: "Link address", exact: true }).fill("/docs");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check(await decoration.count() === 0 && await body.evaluate(() => getSelection()?.toString()) === "target", "Escape clears decoration and retains selection");
  await page.keyboard.press("Meta+k");
  await page.getByRole("textbox", { name: "Link address", exact: true }).fill("/docs");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(250);
  check(await body.locator('a[href="/docs"]').textContent() === "target", "Apply links the original selection");
  check(await body.evaluate((el) => document.activeElement === el), "Applying link returns focus to the editor");
  await page.emulateMedia({ forcedColors: "active" });
  await page.waitForTimeout(300);
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  await page.waitForTimeout(300);
  const tabState = await page.getByRole("tab", { name: "Preview" }).evaluate((el) => ({
    selected: el.getAttribute("aria-selected"), adjust: getComputedStyle(el).forcedColorAdjust,
    background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color
  }));
  const idleTabState = await page.getByRole("tab", { name: "Write", exact: true }).evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color
  }));
  check(tabState.selected === "true" && tabState.adjust === "none" && tabState.background !== idleTabState.background && tabState.color !== idleTabState.color,
    "Selected tab is visually distinct in forced colors", JSON.stringify({ selected: tabState, idle: idleTabState }));
  await page.getByRole("tab", { name: "Write", exact: true }).click();
  await page.locator('.ProseMirror[contenteditable="true"]').click();
  await page.getByRole("button", { name: "Heading 2", exact: true }).click();
  await page.waitForTimeout(300);
  const pressedState = await page.getByRole("button", { name: "Heading 2" }).evaluate((el) => ({
    pressed: el.getAttribute("aria-pressed"), adjust: getComputedStyle(el).forcedColorAdjust,
    background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color
  }));
  const idleToolbarState = await page.getByRole("button", { name: "Heading 3", exact: true }).evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color
  }));
  check(pressedState.pressed === "true" && pressedState.adjust === "none" && pressedState.background !== idleToolbarState.background && pressedState.color !== idleToolbarState.color,
    "Pressed toolbar button is visually distinct in forced colors", JSON.stringify({ pressed: pressedState, idle: idleToolbarState }));
  await page.screenshot({ path: `${out}/forced-colors-selected-pressed.png` });
  await page.emulateMedia({ forcedColors: "none" });
  await context.close();

  const touch = await pageContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await signIn(touch.page);
  await touch.page.getByRole("grid").first().waitFor();
  await touch.page.getByRole("gridcell", { name: "Case study: a two-location specialty coffee roastery", exact: true }).click();
  const sizes = {};
  for (const name of ["More publish options", "More actions", "Back to table"]) {
    sizes[name] = await touch.page.getByRole("button", { name, exact: true }).evaluate((el) => {
      const { width, height } = el.getBoundingClientRect();
      return { width, height };
    });
    check(sizes[name].width >= 40 && sizes[name].height >= 40, `Coarse target “${name}” is at least 40×40`, JSON.stringify(sizes[name]));
  }
  await touch.page.screenshot({ path: `${out}/coarse-header-targets.png` });
  await touch.context.close();
} finally {
  if (fixtureId && headers) {
    await fetch(`${api}/api/cms/collections/articles/records/${fixtureId}`, { method: "DELETE", headers }).catch(() => {});
  }
  await writeFile(`${out}/controls-results.json`, `${JSON.stringify(results, null, 2)}\n`);
  await browser.close();
}
console.log(`${results.length} browser assertions passed; artifacts: ${out}`);
