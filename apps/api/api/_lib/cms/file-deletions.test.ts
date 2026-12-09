import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { createClient } from "@supabase/supabase-js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { collectionRegistry } from "@three-acts/cms-schema";
import { cloneSeedCollections } from "@three-acts/cms-schema/seed";
import deployStatus from "../../deploy-status";
import { FileBlobStore, FileDataStore } from "./file-store";
import { MemoryBlobStore, MemoryDataStore } from "./memory-store";
import { R2BlobStore } from "./r2-blob-store";
import { getDataStore, setBlobStoreForTests, setDataStoreForTests } from "./resolve-store";
import { collectDeletedFiles, deleteRecord, publishQueued } from "./service";
import { SupabaseBlobStore, SupabaseDataStore } from "./supabase-store";
import type { StoredBlob } from "./store";

const library = collectionRegistry.find(({ id }) => id === "media-library")!;
const later = () => new Date(Date.now() + 60_000).toISOString();

function useEnv(t: TestContext, env: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(env)) {
    const original = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
    t.after(() => {
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    });
  }
}

function setup(t: TestContext, blobs = new MemoryBlobStore()) {
  useEnv(t, { AUTH_SECRET: "file-deletions-test-secret", CMS_AUTH_MODE: "open", VERCEL_DEPLOY_HOOK_URL: undefined, VERCEL_TOKEN: undefined, VERCEL_PROJECT_ID: undefined });
  setDataStoreForTests(new MemoryDataStore(() => cloneSeedCollections()));
  setBlobStoreForTests(blobs);
  t.after(() => {
    setDataStoreForTests(undefined);
    setBlobStoreForTests(undefined);
  });
  return blobs;
}

/** Uploads a file and adds it to the library, as Assets does. */
async function addAsset(blobs: MemoryBlobStore, name: string, url?: string) {
  const file = url ?? (await blobs.upload({ bucket: "cms-assets", path: `media-library/file/${name}`, contentType: "image/jpeg", data: Buffer.from([1, 2, 3]) })).url;
  const [record] = await getDataStore().insertRecords(library, [{
    publishStatus: "not_published",
    values: { assetName: name, altText: "", license: "owned", sensitive: false, file, fileType: "image/jpeg", fileSize: 3, uploadedAt: new Date().toISOString() }
  }]);
  return { id: record.id, url: file };
}

const queued = async () => (await getDataStore().listFileDeletions()).map(({ url }) => url);

test("a deleted asset leaves the library at once and keeps its file until a publish made after the delete is live", async (t) => {
  const blobs = setup(t);
  const asset = await addAsset(blobs, "cover.jpg");
  const before = new Date(Date.now() - 1000).toISOString();

  await deleteRecord("media-library", asset.id);
  assert.equal(await getDataStore().getRecord(library, asset.id), null);
  assert.ok(blobs.has(asset.url), "the live site keeps showing the file");
  assert.deepEqual(await queued(), [asset.url]);

  // A snapshot made before the delete is still live: nothing goes.
  assert.deepEqual(await collectDeletedFiles(before), { deleted: 0, kept: 0, failed: 0 });
  assert.ok(blobs.has(asset.url));

  assert.deepEqual(await collectDeletedFiles(later()), { deleted: 1, kept: 0, failed: 0 });
  assert.equal(blobs.has(asset.url), false);
  assert.deepEqual(await queued(), []);
});

test("a file another asset uses or an outside link isn't queued, and a file back in the library is kept", async (t) => {
  const blobs = setup(t);
  const shared = await addAsset(blobs, "shared.jpg");
  const twin = await addAsset(blobs, "shared copy.jpg", shared.url);
  const outside = await addAsset(blobs, "outside.jpg", "https://images.example/outside.jpg");

  await deleteRecord("media-library", shared.id);
  await deleteRecord("media-library", outside.id);
  assert.deepEqual(await queued(), [], "the twin still uses the file; the outside link isn't ours");

  // Queued, then used again (imported back) before the publish: kept.
  await deleteRecord("media-library", twin.id);
  assert.deepEqual(await queued(), [shared.url]);
  await addAsset(blobs, "back again.jpg", shared.url);
  assert.deepEqual(await collectDeletedFiles(later()), { deleted: 0, kept: 1, failed: 0 });
  assert.ok(blobs.has(shared.url));
  assert.deepEqual(await queued(), []);
});

test("a file that can't be deleted stays queued for the next publish", async (t) => {
  let refuse = true;
  class FlakyBlobStore extends MemoryBlobStore {
    override async delete(blob: StoredBlob) {
      if (refuse) throw new Error("storage is down");
      await super.delete(blob);
    }
  }
  const blobs = setup(t, new FlakyBlobStore());
  const asset = await addAsset(blobs, "flaky.jpg");
  await deleteRecord("media-library", asset.id);
  t.mock.method(console, "error", () => {});

  assert.deepEqual(await collectDeletedFiles(later()), { deleted: 0, kept: 0, failed: 1 });
  assert.deepEqual(await queued(), [asset.url]);
  refuse = false;
  assert.deepEqual(await collectDeletedFiles(later()), { deleted: 1, kept: 0, failed: 0 });
  assert.equal(blobs.has(asset.url), false);
});

test("without a deploy hook a publish collects at once; with one, a READY production deployment does", async (t) => {
  const blobs = setup(t);
  const first = await addAsset(blobs, "first.jpg");
  await deleteRecord("media-library", first.id);
  await publishQueued("redirect-rules");
  assert.equal(blobs.has(first.url), false, "the content API serves the new snapshot as soon as the publish ends");

  useEnv(t, { VERCEL_DEPLOY_HOOK_URL: "https://hooks.example/deploy", VERCEL_TOKEN: "token", VERCEL_PROJECT_ID: "prj_site", VERCEL_API_BASE: "https://vercel.invalid" });
  const second = await addAsset(blobs, "second.jpg");
  await deleteRecord("media-library", second.id);
  await publishQueued("redirect-rules");
  assert.ok(blobs.has(second.url), "the old build is live until the rebuild is ready");

  let deployment = { uid: "dpl_new", readyState: "BUILDING", createdAt: Date.now() + 1000, url: "site.example" };
  t.mock.method(globalThis, "fetch", async (input: string | URL) => {
    const url = new URL(String(input));
    const body = url.pathname.startsWith("/v13/") ? { ...deployment, projectId: "prj_site" } : { deployments: [deployment] };
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  });
  const poll = async (query: Record<string, string>) => {
    let status = 0;
    const response = { setHeader() { return this; }, status(code: number) { status = code; return this; }, json() { return this; }, end() { return this; } };
    await deployStatus({ method: "GET", headers: {}, query } as unknown as VercelRequest, response as unknown as VercelResponse);
    assert.equal(status, 200);
  };

  await poll({ after: "dpl_old" });
  assert.ok(blobs.has(second.url), "still building");
  deployment = { ...deployment, readyState: "READY" };
  await poll({ id: "dpl_new" });
  assert.ok(blobs.has(second.url), "a lookup by id may be a preview, so it never collects");
  await poll({ after: "dpl_old" });
  assert.equal(blobs.has(second.url), false);
  assert.deepEqual(await queued(), []);
});

test("blob stores locate only their own files in a CMS bucket", async (t) => {
  const memory = new MemoryBlobStore();
  assert.deepEqual(memory.locate("/dev-storage/cms-assets/media-library/file/a.jpg"), { bucket: "cms-assets", path: "media-library/file/a.jpg" });
  assert.equal(memory.locate("/dev-storage/other-bucket/a.jpg"), null);
  assert.equal(memory.locate("https://images.example/a.jpg"), null);

  const dir = await mkdtemp(join(tmpdir(), "cms-file-deletions-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const files = new FileBlobStore({ dir });
  const { url } = await files.upload({ bucket: "cms-assets", path: "media-library/file/b.jpg", contentType: "image/jpeg", data: Buffer.from([1]) });
  const blob = files.locate(url);
  assert.deepEqual(blob, { bucket: "cms-assets", path: "media-library/file/b.jpg" });
  await files.delete(blob!);
  await assert.rejects(stat(join(dir, "uploads", "cms-assets", "media-library", "file", "b.jpg")), { code: "ENOENT" });
  await files.delete(blob!);
  await assert.rejects(files.delete({ bucket: "cms-assets", path: "../../outside.txt" }), /outside its bucket/);

  useEnv(t, {
    R2_ACCOUNT_ID: "0123456789abcdef0123456789abcdef", R2_ACCESS_KEY_ID: "key", R2_SECRET_ACCESS_KEY: "secret",
    R2_PUBLIC_ORIGIN: "https://media.example.test", R2_BUCKET: "site-media"
  });
  const r2 = new R2BlobStore();
  assert.deepEqual(r2.locate("https://media.example.test/default/cms-assets/products/a%20b.jpg"), { bucket: "site-media", path: "default/cms-assets/products/a b.jpg" });
  for (const other of [
    "https://media.example.test/default/sites/launch/cms-assets/a.jpg", // another site of the workspace
    "https://media.example.test/cms-assets/logo.png", // the agency's own files
    "https://media.example.test/other/cms-assets/a.jpg", // another workspace
    "https://media.example.test/default/cms-assets/%2e%2e/x.jpg",
    "https://elsewhere.example/default/cms-assets/a.jpg"
  ]) assert.equal(r2.locate(other), null, other);
  const sent: unknown[] = [];
  t.mock.method((r2 as unknown as { client: { send: (command: unknown) => Promise<unknown> } }).client, "send", async (command: { input: unknown }) => {
    sent.push(command.input);
    return {};
  });
  await r2.delete({ bucket: "site-media", path: "default/cms-assets/products/a b.jpg" });
  assert.deepEqual(sent, [{ Bucket: "site-media", Key: "default/cms-assets/products/a b.jpg" }]);

  const requests: Array<{ url: string; method: string; body: unknown }> = [];
  useEnv(t, { SUPABASE_URL: "https://project.supabase.invalid", SUPABASE_SERVICE_ROLE_KEY: "service-key" });
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(input instanceof Request ? input.url : input), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return new Response("[]", { headers: { "content-type": "application/json" } });
  });
  const supabase = new SupabaseBlobStore();
  assert.deepEqual(supabase.locate("https://project.supabase.invalid/storage/v1/object/public/cms-assets/media/a%20b.jpg"), { bucket: "cms-assets", path: "media/a b.jpg" });
  assert.equal(supabase.locate("https://project.supabase.invalid/storage/v1/object/public/avatars/a.jpg"), null);
  assert.equal(supabase.locate("https://other.supabase.invalid/storage/v1/object/public/cms-assets/a.jpg"), null);
  await supabase.delete({ bucket: "cms-assets", path: "media/a b.jpg" });
  assert.equal(requests.at(-1)?.method, "DELETE");
  assert.match(requests.at(-1)?.url ?? "", /\/storage\/v1\/object\/cms-assets$/);
  assert.deepEqual(requests.at(-1)?.body, { prefixes: ["media/a b.jpg"] });
});

test("the deletion queue keeps the first request time, survives a restart (file store) and writes its own table (Supabase)", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "cms-file-deletions-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const first = new FileDataStore({ dir, seedIfMissing: false });
  await first.queueFileDeletions(["/api/uploads/cms-assets/a.jpg", "/api/uploads/cms-assets/b.jpg"], "2026-12-01T00:00:00.000Z");
  await first.queueFileDeletions(["/api/uploads/cms-assets/a.jpg"], "2026-12-05T00:00:00.000Z");
  const second = new FileDataStore({ dir, seedIfMissing: false });
  assert.deepEqual(await second.listFileDeletions(), [
    { url: "/api/uploads/cms-assets/a.jpg", requestedAt: "2026-12-01T00:00:00.000Z" },
    { url: "/api/uploads/cms-assets/b.jpg", requestedAt: "2026-12-01T00:00:00.000Z" }
  ]);
  await second.dropFileDeletions(["/api/uploads/cms-assets/a.jpg"]);
  assert.deepEqual((await first.listFileDeletions()).map(({ url }) => url), ["/api/uploads/cms-assets/b.jpg"]);
  assert.ok(JSON.parse(await readFile(join(dir, ".file-deletions.json"), "utf8")).deletions);

  const requests: Array<{ url: URL; method: string; body: unknown; prefer: string | null }> = [];
  const client = createClient("https://cms-provider.invalid", "local-test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      requests.push({ url: new URL(String(input)), method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined, prefer: new Headers(init?.headers).get("prefer") });
      const rows = init?.method === "GET" || !init?.method ? [{ url: "https://cdn.example/a.jpg", requested_at: "2026-12-01T00:00:00+00:00" }] : [];
      return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
    } }
  });
  const supabase = new SupabaseDataStore(() => client);
  await supabase.queueFileDeletions(["https://cdn.example/a.jpg", "https://cdn.example/a.jpg"], "2026-12-01T00:00:00.000Z");
  assert.equal(requests[0].url.pathname, "/rest/v1/cms_file_deletions");
  assert.equal(requests[0].url.searchParams.get("on_conflict"), "url");
  assert.match(requests[0].prefer ?? "", /resolution=ignore-duplicates/);
  assert.deepEqual(requests[0].body, [{ url: "https://cdn.example/a.jpg", requested_at: "2026-12-01T00:00:00.000Z" }]);
  assert.deepEqual(await supabase.listFileDeletions(), [{ url: "https://cdn.example/a.jpg", requestedAt: "2026-12-01T00:00:00.000Z" }]);
  await supabase.dropFileDeletions(["https://cdn.example/a.jpg"]);
  assert.equal(requests.at(-1)?.method, "DELETE");
  assert.equal(requests.at(-1)?.url.searchParams.get("url"), "in.(https://cdn.example/a.jpg)");
});
