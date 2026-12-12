import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  assetFileUrls, collectionRegistry, findAssetUses, parseImageGallery, parseImageValue,
  type CmsDataAdapter, type CmsRecord, type ImageField, type ImageGalleryField
} from "../src/cms/types";
import { canPickMedia, mediaFileLoader, mediaFileOptions, pickedMediaValue } from "../src/lib/media-files";

const media = collectionRegistry.find(collection => collection.id === "media-library")!;
const field: ImageField = { key: "coverImage", label: "Cover image", type: "image", bucket: "cms-assets", accept: "image/*" };
const row = {
  id: "a", values: {
    file: "https://cdn.example/studio/a3_blossom.jpg", fileSize: 31200, fileType: "image/jpeg",
    assetName: "blossom.jpg", altText: "Almond blossom in spring", width: 640, height: 480
  }
} as CmsRecord;
const [photo] = mediaFileOptions([media], new Map([[media.id, [row]]]));

test("the existing URL carries library facts and an independently editable default description", () => {
  const selected = parseImageValue(pickedMediaValue(field, "", photo));
  assert.deepEqual(selected, {
    src: row.values.file, fileName: "blossom.jpg", alt: row.values.altText, width: 640, height: 480, size: 31200
  });
  const local = JSON.stringify({ ...selected, alt: "Close-up of buds" });
  assert.equal(parseImageValue(pickedMediaValue(field, local, photo))?.alt, "Close-up of buds");
  assert.equal(parseImageValue(pickedMediaValue({ ...field, altText: false }, "", photo))?.alt, undefined);
  assert.equal(pickedMediaValue({ ...field, type: "asset" }, "", photo), row.values.file);
  assert.equal(canPickMedia({ ...field, type: "video", accept: undefined }, photo), false);
  assert.equal(canPickMedia({ ...field, accept: ".avif" }, photo), false);
  assert.equal(canPickMedia(field, { ...photo, contentType: "application/pdf" }), false);
  for (const href of ["javascript:bad", "https://", "https://user@outside.example/bad.jpg", "//outside.example/path"]) {
    assert.equal(canPickMedia(field, { ...photo, href }), false);
  }
});

test("full galleries allow precise replacement without dropping siblings or appending", () => {
  const gallery: ImageGalleryField = { ...field, type: "image-gallery", maxItems: 2 };
  const current = JSON.stringify([{ src: "/one.jpg", alt: "First" }, { src: "/two.jpg" }]);
  assert.equal(pickedMediaValue(gallery, current, photo), current);
  assert.equal(pickedMediaValue(gallery, current, photo, 2), current);
  const next = parseImageGallery(pickedMediaValue(gallery, current, photo, 1));
  assert.equal(next.length, 2);
  assert.deepEqual(next[0], { src: "/one.jpg", alt: "First" });
  assert.equal(next[1].src, row.values.file);
});

test("concurrent loads share only the current adapter's request and a later open refreshes", async () => {
  let calls = 0;
  const adapter = (records: CmsRecord[]) => ({
    async listCollections() { return [media]; },
    async listRecords() { calls++; return { records, total: records.length }; }
  } as CmsDataAdapter);
  const first = adapter([row]);
  const other = adapter([]);
  const [one, two, three] = await Promise.all([mediaFileLoader(first)(), mediaFileLoader(first)(), mediaFileLoader(other)()]);
  assert.equal(calls, 2);
  assert.deepEqual(one, two);
  assert.equal(three.length, 0);
  await mediaFileLoader(first)();
  assert.equal(calls, 3);
});

test("current and historical URLs have separate field counts and snapshot labels", () => {
  const articles = collectionRegistry.find(collection => collection.id === "articles")!;
  const old = "/old.jpg";
  const urls = assetFileUrls({ file: photo.href, previousFiles: JSON.stringify([old, old + "#top"]) });
  const uses = findAssetUses(articles, [{
    ...row, values: { coverImage: photo.href, body: "[Related](/old.jpg-extra)" },
    liveValues: { coverImage: old + "?size=240" }
  }], urls);
  assert.deepEqual(uses.map(use => [use.assetUrl, use.working, use.live]), [[photo.href, true, false], [old, false, true]]);
});

test("the version panel retains the original file name and qualifies earlier untracked activity", async () => {
  (globalThis as { React?: typeof React }).React = React;
  const { AssetUsage } = await import("../src/components/assets/asset-usage");
  const { toAsset } = await import("../src/components/assets/asset-files");
  const render = (asset: CmsRecord) => renderToStaticMarkup(React.createElement(AssetUsage, {
    asset: toAsset(asset), lookup: { uses: [], complete: true }, onOpen() {}, retry() {}
  }));
  const history = JSON.stringify([{ url: "/dawn-dition-01.jpg", name: "Dawn édition 01.jpg" }, "/older.jpg"]);
  const html = render({ ...row, values: { ...row.values, previousFiles: history } });
  assert.match(html, /Dawn édition 01.jpg/);
  assert.doesNotMatch(html, /dawn-dition-01.jpg/);
  assert.match(html, /older.jpg/);
  assert.match(render(row), /before file history was introduced/);
});

test("redirect destinations and evidence are saved uses while read-only attachments have no dead action", async () => {
  (globalThis as { React?: typeof React }).React = React;
  const { AssetUsage } = await import("../src/components/assets/asset-usage");
  const { toAsset } = await import("../src/components/assets/asset-files");
  const redirects = collectionRegistry.find(collection => collection.id === "redirect-rules")!;
  const forms = collectionRegistry.find(collection => collection.id === "form-submissions")!;
  const current = "/guide.pdf";
  const previous = "/old-guide.pdf";
  const asset = toAsset({ ...row, values: { file: current, assetName: "guide.pdf", previousFiles: JSON.stringify([previous]) } });
  const urls = [current, previous];
  const uses = [
    ...findAssetUses(redirects, [{ ...row, values: {
      sourcePath: "downloads", targetUrl: previous + "?dl=1#page=2", evidence: current
    } }], urls),
    ...findAssetUses(forms, [{ ...row, values: { attachment: current } }], urls)
  ];
  const html = renderToStaticMarkup(React.createElement(AssetUsage, {
    asset, lookup: { uses, complete: true }, onOpen() {}, retry() {}
  }));
  assert.match(html, /Previous file · 1 place/);
  assert.match(html, /Current file · 2 places/);
  assert.match(html, /Redirects · Target URL · Saved/);
  assert.match(html, /Redirects · Evidence · Saved/);
  assert.match(html, /Attachment · Read-only/);
  assert.equal(html.match(/<button /g)?.length, 2);
  assert.doesNotMatch(html, /Working only|Publish when ready/);
});
