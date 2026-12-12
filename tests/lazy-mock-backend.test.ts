import assert from "node:assert/strict";
import { it } from "node:test";
import { lazyMockCmsBackend } from "../src/cms/lazy-mock-backend.ts";
import { mockCmsBackend } from "../src/cms/mock-adapter.ts";

it("offers the same actions before and after loading the mock backend", async (t) => {
  Object.defineProperty(globalThis, "window", { configurable: true, value: { setTimeout: globalThis.setTimeout } });
  t.after(() => Reflect.deleteProperty(globalThis, "window"));
  for (const key of ["data", "storage", "people", "publishing"] as const) {
    assert.deepEqual(Object.keys(lazyMockCmsBackend[key] ?? {}).sort(), Object.keys(mockCmsBackend[key] ?? {}).sort(), key);
  }
  const collections = await lazyMockCmsBackend.data.listCollections();
  assert.deepEqual(collections, await mockCmsBackend.data.listCollections());
});
