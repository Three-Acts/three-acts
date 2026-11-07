import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const cms = process.env.CMS_URL ?? "http://localhost:5204";
const out = process.env.MEDIA_BUTTON_OUT ?? "output/playwright/cms-audit-r3/media-buttons";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];
const check = (condition, label, evidence = "") => {
  results.push({ result: condition ? "PASS" : "FAIL", label, evidence });
  if (!condition) throw new Error(`${label}${evidence ? ` (${evidence})` : ""}`);
};

async function inspect(page, label) {
  await page.goto(`${cms}/field-controls`);
  await page.getByRole("heading", { name: "Images & media", exact: true }).scrollIntoViewIfNeeded();
  const media = page.locator('[data-field-type="image-gallery"]');
  const browse = media.getByRole("button", { name: "Browse files", exact: true });
  const replace = media.locator("label").filter({ hasText: "Replace" }).first();
  const remove = media.getByRole("button", { name: /Delete/ }).first();
  const stats = await Promise.all([browse, replace, remove].map((control) => control.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      text: element.textContent?.trim(),
      height: rect.height,
      width: rect.width,
      background: style.backgroundColor,
      shadow: style.boxShadow,
      border: style.borderTopWidth,
      classes: element.className,
      nestedFileInput: Boolean(element.querySelector('input[type="file"]'))
    };
  })));
  check(stats.every((item) => item.height >= (label === "coarse" ? 40 : 24)), `${label} media actions retain target height`, JSON.stringify(stats));
  check(stats.every((item) => item.shadow !== "none" && item.border === "0px"), `${label} media actions use shared button shadow and no bespoke borders`, JSON.stringify(stats));
  check(stats[0].classes.includes("bg-cms-surface") && stats[1].classes.includes("bg-cms-surface") && stats[2].classes.includes("bg-cms-danger-fill"), `${label} Browse and Replace use normal; Delete uses danger`, JSON.stringify(stats.map(({ classes }) => classes)));
  check(stats[1].nestedFileInput && stats[1].classes.includes("has-[:focus-visible]:outline-2"), `${label} Replace retains its hidden file input and keyboard focus transfer ring`);
  await page.screenshot({ path: `${out}/media-actions-${label}.png` });
  return stats;
}

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await inspect(desktop, "desktop");
  const touch = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await inspect(touch, "coarse");
  await desktop.close();
  await touch.close();
} finally {
  await writeFile(`${out}/media-button-results.json`, `${JSON.stringify(results, null, 2)}\n`);
  await browser.close();
}
console.log(`${results.length} media button assertions passed; artifacts: ${out}`);
