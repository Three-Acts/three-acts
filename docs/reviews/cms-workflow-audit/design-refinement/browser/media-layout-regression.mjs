import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

// The component gallery is intentionally available only in Vite development.
const cms = process.env.CMS_URL ?? "http://localhost:5204";
const out = process.env.MEDIA_LAYOUT_OUT ?? "output/playwright/cms-design-refinement/media-final";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];
const check = (condition, label, evidence = "") => {
  results.push({ result: condition ? "PASS" : "FAIL", label, evidence });
  if (!condition) throw new Error(`${label}${evidence ? ` (${evidence})` : ""}`);
};
const svg = (name, width, height, color) => ({
  name,
  mimeType: "image/svg+xml",
  buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="${color}"/><circle cx="${width / 2}" cy="${height / 2}" r="${Math.min(width, height) / 4}" fill="#fff"/></svg>`)
});

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(`${cms}/field-controls`);
  await page.getByRole("heading", { name: "Images & media", exact: true }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Empty values", exact: true }).click();

  const gallery = page.locator('[data-field-type="image-gallery"]');
  const addInput = gallery.locator('input[type="file"][id$="gallery-add"]');
  const fixtures = [
    svg("r3-landscape.svg", 1600, 900, "#2c6a93"),
    svg("r3-portrait.svg", 480, 800, "#9b6321"),
    svg("r3-square.svg", 700, 700, "#763f8a")
  ];
  await addInput.setInputFiles(fixtures);
  const list = gallery.getByRole("list", { name: "Image gallery images" });
  await list.getByRole("listitem").nth(2).waitFor({ timeout: 15000 });
  await gallery.getByRole("textbox", { name: "Alt text for r3-portrait.svg" }).fill("Portrait preview description");
  await gallery.getByRole("textbox", { name: "Alt text for r3-square.svg" }).fill("Square preview description");

  const measurements = async () => gallery.locator('[role="listitem"] article').evaluateAll((cards) => cards.map((card) => {
    const preview = card.children[0];
    const details = card.children[1];
    const image = card.querySelector("img");
    const previewRect = preview.getBoundingClientRect();
    const detailsRect = details.getBoundingClientRect();
    const imageRect = image?.getBoundingClientRect();
    return {
      name: card.getAttribute("aria-label") ?? "missing image",
      preview: { width: previewRect.width, height: previewRect.height },
      details: { width: detailsRect.width, height: detailsRect.height },
      card: { width: card.getBoundingClientRect().width, height: card.getBoundingClientRect().height },
      natural: image ? { width: image.naturalWidth, height: image.naturalHeight } : null,
      imageBox: imageRect ? { width: imageRect.width, height: imageRect.height, fit: getComputedStyle(image).objectFit } : null
    };
  }));
  const editMetrics = await measurements();
  check(editMetrics.length === 3 && editMetrics.every((item) => Math.abs(item.preview.height - item.details.height) < 1 && Math.abs(item.preview.width - item.preview.height * (item.imageBox.width / item.imageBox.height)) < 1),
    "Edit-mode preview width follows intrinsic ratio and details height", JSON.stringify(editMetrics));
  check(editMetrics.every((item) => item.imageBox?.fit === "contain" && item.natural?.width > 0 && item.natural?.height > 0),
    "Square, portrait and landscape assets use intrinsic, contained images");
  await page.screenshot({ path: `${out}/gallery-edit-desktop.png` });

  const readOnly = page.getByRole("switch", { name: "Read-only mode", exact: true });
  await readOnly.click();
  await page.waitForTimeout(100);
  const readOnlyMetrics = await measurements();
  check(readOnlyMetrics.every((item) => Math.abs(item.preview.height - item.details.height) < 1),
    "Read-only preview cells track details with and without alt text", JSON.stringify(readOnlyMetrics));
  check(readOnlyMetrics.find((item) => item.name.includes("r3-landscape"))?.details.height < readOnlyMetrics.find((item) => item.name.includes("r3-square"))?.details.height,
    "Blank-alt landscape omits its caption while described square keeps one");
  await page.screenshot({ path: `${out}/gallery-readonly-desktop.png` });

  await page.setViewportSize({ width: 390, height: 844 });
  const narrow = await measurements();
  const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  const narrowGeometry = await gallery.locator('[role="listitem"] article').evaluateAll((cards) => cards.map((card) => {
    const preview = card.children[0].getBoundingClientRect();
    const details = card.children[1].getBoundingClientRect();
    return { previewBottom: preview.bottom, detailsTop: details.top, cardRight: card.getBoundingClientRect().right };
  }));
  check(narrow.every((item) => item.preview.width <= Math.min(item.card.width, 160.5) && item.preview.height <= 160.5 && Math.abs(item.preview.width / item.preview.height - item.natural.width / item.natural.height) < 0.01) && narrowGeometry.every((item) => item.detailsTop >= item.previewBottom - 1 && item.cardRight <= overflow.viewport) && overflow.width === overflow.viewport,
    "390px gallery preserves intrinsic ratios within 160px bounds, without letterboxing, overlap or horizontal overflow", JSON.stringify({ narrow, narrowGeometry, overflow }));
  await page.screenshot({ path: `${out}/gallery-readonly-390.png`, fullPage: false });

  // The single image path shares AssetTile.Preview; ensure its labeled alt editor still fits.
  await readOnly.click();
  const imageControl = page.locator('[data-field-type="image"]');
  await imageControl.locator('input[type="file"][id$="-cover"]').setInputFiles(svg("r3-cover-landscape.svg", 1600, 900, "#285a75"));
  const altInput = imageControl.getByRole("textbox", { name: "Alt text for r3-cover-landscape.svg" });
  await altInput.waitFor({ timeout: 15000 });
  await altInput.fill("Single cover alt text remains labeled and editable");
  await imageControl.locator("article").scrollIntoViewIfNeeded();
  const single = await imageControl.locator("article").evaluate((card) => {
    const preview = card.children[0].getBoundingClientRect();
    const details = card.children[1].getBoundingClientRect();
    return { preview: { width: preview.width, height: preview.height }, details: { width: details.width, height: details.height } };
  });
  check(Math.abs(single.preview.width / single.preview.height - 1600 / 900) < 0.01 && single.details.height > 0 && await altInput.isVisible() && single.details.width > 150, "Single image keeps the labeled alt editor readable below a fitted preview", JSON.stringify(single));
  await page.screenshot({ path: `${out}/single-cover-390.png`, fullPage: false });

  // Gallery keyboard reorder still moves the focused card and announces its new position.
  const firstCard = list.getByRole("listitem").nth(0).locator("article");
  await firstCard.focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(100);
  check(await gallery.getByText(/Image 1 moved to position 2 of 3\./).count() === 1, "Gallery keyboard reorder still announces the moved image");

  await context.close();
} finally {
  await writeFile(`${out}/media-layout-results.json`, `${JSON.stringify(results, null, 2)}\n`);
  await browser.close();
}
console.log(`${results.length} media-layout assertions passed; artifacts: ${out}`);
