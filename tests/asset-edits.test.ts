import assert from "node:assert/strict";
import test from "node:test";
import { CmsError, type CmsDataAdapter, type CmsRecord } from "../src/cms/types";
import { assetEdits, createAssetEdits } from "../src/components/assets/asset-edits";
import { prepareLibraryFile } from "../src/components/assets/asset-uploads";

const collection = "media-library";
const asset: CmsRecord = {
  id: "x", createdAt: "2026-01-01", modifiedAt: "2026-01-01", publishStatus: "not_published",
  values: { file: "/old.jpg", altText: "", sensitive: false, license: "owned" }
};
const file = new File(["a"], "Cover.jpg", { type: "image/jpeg" });
const upload = async () => ({ fileName: file.name, size: file.size, url: "/new.jpg", path: "new.jpg" });

test("blur, toggle, navigate, fail, reopen and retry against the last confirmed version", async () => {
  const requests: string[] = [];
  let server = asset;
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  const data = {
    async getRecord() { return server; },
    async saveRecord(_collection, next, options) {
      requests.push(options!.expectedModifiedAt!);
      if (requests.length === 1) await delayed;
      if (requests.length === 2) throw new CmsError("unavailable", "Dropped");
      server = { ...next, modifiedAt: "2026-01-0" + (requests.length + 1) };
      return server;
    }
  } as CmsDataAdapter;
  const queue = assetEdits(data, collection);
  const leave = queue.subscribe(() => {});
  const first = queue.save(asset, { altText: "Orange sunset" });
  queue.save(asset, { sensitive: true });
  queue.save(asset, { license: "licensed" });
  assert.equal(queue.snapshot().get(asset.id)?.record.values.sensitive, true);
  leave();
  release();
  await first;
  const reopened = assetEdits(data, collection);
  reopened.refresh([server]);
  assert.equal(reopened.snapshot().get(asset.id)?.status, "failed");
  assert.equal(assetEdits({ ...data }, collection).snapshot().size, 0);
  assert.deepEqual(requests, ["2026-01-01", "2026-01-02"]);
  await reopened.retry(asset.id);
  assert.deepEqual(requests, ["2026-01-01", "2026-01-02", "2026-01-02"]);
  assert.equal(reopened.snapshot().get(asset.id)?.status, "saved");
  assert.deepEqual(server.values, { ...asset.values, altText: "Orange sunset", sensitive: true, license: "licensed" });
});

test("a dropped response is recognised before sending the next patch and never overwrites competing edits", async () => {
  for (const competing of [false, true]) {
    let server = asset;
    let writes = 0;
    const edits = createAssetEdits({
      async getRecord() { return server; },
      async saveRecord(_collection, next, options) {
        assert.equal(options?.expectedModifiedAt, server.modifiedAt);
        server = { ...next, modifiedAt: "2026-01-02" };
        if (++writes === 1) throw new Error("Lost response");
        return server;
      }
    }, collection);
    await edits.save(asset, { altText: "Dusk" });
    edits.save(asset, { sensitive: true });
    if (competing) server = { ...server, modifiedAt: "2026-01-03", values: { ...server.values, altText: "Sunset" } };
    await edits.retry(asset.id);
    const state = edits.snapshot().get(asset.id);
    assert.equal(state?.status, competing ? "conflict" : "saved");
    assert.equal(state?.record.values.altText, "Dusk");
    assert.equal(server.values.sensitive, !competing);
    assert.equal(writes, competing ? 1 : 2);
    if (competing) {
      await edits.discard(asset.id);
      assert.equal(edits.snapshot().get(asset.id)?.record.values.altText, "Sunset");
    }
  }
});

test("repeated toggles that return to the original value survive a delayed first write", async () => {
  const writes: boolean[] = [];
  const edits = createAssetEdits({
    async getRecord() { return asset; },
    async saveRecord(_collection, next) {
      writes.push(Boolean(next.values.sensitive));
      return next;
    }
  }, collection);
  const save = edits.save(asset, { sensitive: true });
  edits.save(asset, { sensitive: false });
  await save;
  assert.deepEqual(writes, [true, false]);
});

test("upload retries reuse the receipt and reconcile missing responses", async () => {
  for (const committed of [false, true]) {
    let uploads = 0;
    let creates = 0;
    const records: CmsRecord[] = [];
    const attempt = prepareLibraryFile({
      storage: { uploadAsset: () => { uploads++; return upload(); } },
      data: {
        async listRecords() { return { records, total: records.length }; },
        async createRecord(_collection, values) {
          creates++;
          const record = { ...asset, values: values as CmsRecord["values"] };
          if (committed || creates > 1) records.push(record);
          if (creates === 1) throw new Error("Offline");
          return record;
        }
      } as CmsDataAdapter
    }, collection, file);
    await assert.rejects(attempt.create(), /Offline/);
    const result = await attempt.create();
    assert.equal(result.values.file, "/new.jpg");
    assert.equal(uploads, 1);
    assert.equal(creates, committed ? 1 : 2);
    assert.equal(records.length, 1);
  }
});

test("a replacement and queued alt change share revisions and a single upload after interruption", async () => {
  let uploads = 0;
  const attempt = prepareLibraryFile({
    storage: { uploadAsset: () => { uploads++; return upload(); } }, data: {} as CmsDataAdapter
  }, collection, file);
  let server = asset;
  let writes = 0;
  let notices = 0;
  const edits = createAssetEdits({
    async getRecord() { return server; },
    async saveRecord(_collection, next) {
      if (++writes === 1) throw new Error("Failed");
      server = next;
      return server;
    }
  }, collection);
  const first = edits.save(asset, {}, { prepare: attempt.prepare, onSaved: () => notices++ });
  edits.save(asset, { altText: "New cover" });
  await first;
  await edits.retry(asset.id);
  assert.equal(uploads, 1);
  assert.equal(server.values.altText, "New cover");
  assert.equal(server.values.file, "/new.jpg");
  assert.equal(notices, 1);
});

test("a late first commit between retry read and save is reconciled without dropping the queued toggle", async () => {
  let server = asset;
  let first!: CmsRecord;
  let writes = 0;
  const edits = createAssetEdits({
    async getRecord() { return server; },
    async saveRecord(_collection, next, options) {
      writes++;
      if (writes === 1) {
        first = next;
        throw new Error("Timed out");
      }
      if (writes === 2) {
        server = { ...first, modifiedAt: "2026-01-02" };
        throw new CmsError("conflict", "Changed");
      }
      assert.equal(options?.expectedModifiedAt, server.modifiedAt);
      return server = next;
    }
  }, collection);
  await edits.save(asset, { altText: "Morning" });
  edits.save(asset, { sensitive: true });
  await edits.retry(asset.id);
  assert.equal(writes, 3);
  assert.equal(server.values.altText, "Morning");
  assert.equal(server.values.sensitive, true);
  assert.equal(edits.snapshot().get(asset.id)?.status, "saved");
});

test("a missing server row keeps the local draft until explicit discard", async () => {
  const missing = async () => { throw new CmsError("not_found", "Removed"); };
  const edits = createAssetEdits({ getRecord: missing, saveRecord: missing }, collection);
  await edits.save(asset, { altText: "Still useful text" });
  edits.refresh([]);
  assert.equal(edits.snapshot().get(asset.id)?.record.values.altText, "Still useful text");
  assert.equal(await edits.discard(asset.id), "removed");
  assert.equal(edits.snapshot().has(asset.id), false);
});

test("matching recovered metadata never authorises a queued replacement over another editor’s file", async () => {
  let server = asset;
  let writes = 0;
  let uploads = 0;
  let notices = 0;
  const edits = createAssetEdits({
    async getRecord() { return server; },
    async saveRecord(_collection, next) {
      writes++;
      server = { ...next, modifiedAt: "2026-01-02" };
      throw new Error("Reply lost");
    }
  }, collection);
  const first = edits.save(asset, { altText: "New description" });
  edits.save(asset, {}, {
    async prepare() { uploads++; return { file: "/mine.jpg" }; },
    onSaved: () => notices++
  });
  await first;
  server = { ...server, modifiedAt: "2026-01-03", values: { ...server.values, file: "/theirs.jpg" } };
  await edits.retry(asset.id);
  assert.equal(edits.snapshot().get(asset.id)?.status, "conflict");
  assert.equal(edits.snapshot().get(asset.id)?.record.values.altText, "New description");
  assert.equal(server.values.file, "/theirs.jpg");
  assert.equal(writes, 1);
  assert.equal(uploads, 0);
  assert.equal(notices, 0);
});
