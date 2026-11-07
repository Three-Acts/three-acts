import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const cms = process.env.CMS_URL ?? "http://localhost:5204";
const api = process.env.API_URL ?? "http://localhost:5205";
const out = process.env.CONTROLS_OUT ?? "output/playwright/cms-audit-r3/controls";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const results = [];
const ids = [];
let headers;
const check = (condition, label, evidence = "") => {
  results.push({ result: condition ? "PASS" : "FAIL", label, evidence });
  if (!condition) throw new Error(`${label}${evidence ? ` (${evidence})` : ""}`);
};
const records = `${api}/api/cms/collections/articles/records`;

async function createAndOpen(title, slug, body = "") {
  const response = await page.request.post(records, { headers, data: { values: { title, slug, excerpt: "Selection regression fixture.", body } } });
  const record = (await response.json()).data;
  if (!response.ok() || !record?.id) throw new Error(`Fixture create failed: ${response.status()}`);
  ids.push(record.id);
  await page.reload();
  await page.getByRole("button", { name: /^Publish site/ }).waitFor();
  await page.getByRole("searchbox").first().fill(title);
  await page.getByRole("gridcell", { name: title, exact: true }).click();
  return page.locator('[contenteditable="true"]').first();
}

try {
  await page.goto(cms);
  const email = page.getByRole("textbox", { name: "Email", exact: true });
  if (await email.isVisible().catch(() => false)) {
    await email.fill("link-regression-r3@example.test");
    await page.getByRole("textbox", { name: "Password", exact: true }).fill("local");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  }
  await page.getByRole("button", { name: /^Publish site/ }).waitFor();
  headers = { Authorization: `Bearer ${await page.evaluate(() => JSON.parse(localStorage.getItem("three-acts:cms-session:v1")).session.token)}` };

  const stamp = Date.now();
  const body = await createAndOpen(`Link regression ${stamp}`, `link-regression-${stamp}`);
  await body.click();
  await page.keyboard.type("Intro with ");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("bold words");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type(" and ");
  await page.keyboard.press("ControlOrMeta+i");
  await page.keyboard.type("emphasis");
  await page.keyboard.press("ControlOrMeta+i");
  await page.keyboard.type(" plus `inline code` and snake_case_names.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("## Section heading");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- first item");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second item");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("> A quoted line");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Read the docs");
  for (let index = 0; index < "Read the docs".length; index++) await page.keyboard.press("Shift+ArrowLeft");
  check(await body.evaluate(() => getSelection()?.toString()) === "Read the docs", "Full input-rule path leaves intended DOM selection");
  await page.keyboard.press("ControlOrMeta+k");
  const linkInput = page.getByPlaceholder("https://… or /shop/…");
  await linkInput.waitFor();
  const decoration = page.locator(".cms-link-selection");
  await decoration.waitFor();
  check((await decoration.allTextContents()).join("") === "Read the docs", "Popover saves and decorates the selected range");
  await page.screenshot({ path: `${out}/link-regression-target.png` });

  await linkInput.fill("javascript:alert(1)");
  await linkInput.press("Enter");
  await page.getByRole("alert").filter({ hasText: /link|URL|address/i }).first().waitFor();
  check((await decoration.allTextContents()).join("") === "Read the docs", "Unsafe URL rejection keeps the saved range");

  // Force the actual ProseMirror selection to a caret while the link form keeps
  // focus. This adverse state reproduces the form's old empty-selection branch.
  const collapsedState = await body.evaluate((element) => {
    const editor = element.editor;
    if (!editor) throw new Error("Tiptap editor instance is not attached to the editable DOM");
    editor.commands.setTextSelection({ from: 1, to: 1 });
    return { empty: editor.state.selection.empty, from: editor.state.selection.from, to: editor.state.selection.to };
  });
  check(await linkInput.isVisible() && await decoration.textContent() === "Read the docs", "Collapsed live selection leaves the saved range and popover intact");
  check(collapsedState.empty && collapsedState.from === collapsedState.to, "Test collapses ProseMirror selection while the link form has focus", JSON.stringify(collapsedState));
  await page.screenshot({ path: `${out}/link-regression-collapsed-live-selection.png` });
  await linkInput.fill("https://threeacts.dev/docs");
  await linkInput.press("Enter");
  await page.waitForTimeout(300);
  check(await body.locator('a[href="https://threeacts.dev/docs"]').textContent() === "Read the docs", "Apply restores saved range instead of inserting URL at the caret");
  await page.waitForFunction(() => [...document.querySelectorAll('[role="status"]')].some((item) => /^Saved/.test(item.textContent || "")), null, { timeout: 15000 });
  await page.waitForTimeout(1200);
  const savedRecords = (await (await page.request.get(records, { headers })).json()).data.records;
  const stored = savedRecords.find((record) => record.id === ids[0]);
  check(String(stored?.values.body).includes("[Read the docs](https://threeacts.dev/docs)") && !String(stored?.values.body).includes("Read the docshttps://"), "Autosaved Markdown links only the selected words", String(stored?.values.body));

  const caretBody = await createAndOpen(`Link caret ${stamp}`, `link-caret-${stamp}`, "Insert at caret.");
  await caretBody.click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("ControlOrMeta+k");
  const caretInput = page.getByPlaceholder("https://… or /shop/…");
  await caretInput.waitFor();
  check(await page.locator(".cms-link-selection").count() === 0, "Collapsed caret has no selected-range decoration");
  await caretInput.fill("/new-link");
  await caretInput.press("Enter");
  await page.waitForTimeout(200);
  check(await caretBody.locator('a[href="/new-link"]').textContent() === "/new-link", "Link at caret still inserts a linked URL");
} finally {
  if (headers) {
    for (const id of ids) await page.request.delete(`${records}/${id}`, { headers }).catch(() => {});
  }
  await writeFile(`${out}/link-selection-results.json`, `${JSON.stringify(results, null, 2)}\n`);
  await context.close();
  await browser.close();
}
console.log(`${results.length} rich-text selection assertions passed; artifacts: ${out}`);
