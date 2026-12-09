import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { collectionRegistry } from "@three-acts/cms-schema";
import type { CmsCollectionSummary } from "../src/cms/types.ts";
import { areaFromHash, areaGroups, collectionArea, landingCollection } from "../src/components/site/site-areas.ts";
import type { CollectionGroup } from "../src/components/workspace/collection-sidebar.tsx";

// The registry's record collections, grouped as the workspace store groups them.
const groups: CollectionGroup[] = [];
for (const collection of collectionRegistry.filter((entry) => !entry.settingsView)) {
  const summary = { id: collection.id, label: collection.label, count: 1 } as CmsCollectionSummary;
  const group = groups.find((entry) => entry.group === collection.group);
  if (group) group.collections.push(summary);
  else groups.push({ group: collection.group, collections: [summary] });
}

describe("site areas", () => {
  it("lists each record collection in at most one panel", () => {
    const cms = areaGroups("cms", groups).flatMap(({ collections }) => collections.map(({ id }) => id));
    const ecommerce = areaGroups("ecommerce", groups).flatMap(({ collections }) => collections.map(({ id }) => id));
    assert.equal(cms.filter((id) => ecommerce.includes(id)).length, 0);
    for (const id of [...cms, ...ecommerce]) assert.notEqual(collectionArea(id), null, id);
    assert.ok(cms.includes("articles"));
  });

  it("shows the shop as Sales and Catalogue with short names, without customers or reviews", () => {
    const ecommerce = areaGroups("ecommerce", groups);
    assert.deepEqual(ecommerce.map(({ group }) => group), ["Sales", "Catalogue"]);
    assert.deepEqual(ecommerce.flatMap(({ collections }) => collections.map(({ label }) => label)), ["Orders", "Discounts", "Products", "Categories"]);
    assert.equal(collectionArea("customers"), null);
    assert.equal(collectionArea("product-reviews"), null);
  });

  it("reads the area from the address, including the dashboard's older links", () => {
    assert.equal(areaFromHash("#pages"), "pages");
    assert.equal(areaFromHash("#settings"), "settings");
    assert.equal(areaFromHash("#site-settings"), "settings");
    assert.equal(areaFromHash("#page-settings"), "pages");
    assert.equal(areaFromHash(""), null);
    assert.equal(areaFromHash("#nope"), null);
  });

  it("reopens an area on the collection last open there, else its first", () => {
    assert.equal(landingCollection("ecommerce", groups), "orders");
    assert.equal(landingCollection("ecommerce", groups, "products"), "products");
    assert.equal(landingCollection("cms", groups, "products"), "articles");
    assert.equal(landingCollection("ecommerce", groups, "customers"), "orders");
  });
});
