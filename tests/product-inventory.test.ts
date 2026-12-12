import assert from "node:assert/strict";
import { test } from "node:test";
import { collectionRegistry, type CmsRecord } from "@three-acts/authoring/cms";
import { parseCsv } from "../src/lib/csv.ts";
import { autoMapColumns, previewImport } from "../src/lib/import-preview.ts";
import { inventoryGuidance } from "../src/lib/product-inventory.ts";
import { productImport } from "../src/components/import/area-imports.ts";

const record: CmsRecord = {
  id: "consultation", createdAt: "", modifiedAt: "", publishStatus: "draft",
  values: { inventory: 1, availability: "low_stock" },
  liveValues: { inventory: 5, availability: "in_stock" }
};

test("preview preserves raw failures and gives blank and explicit zero the same draft count", () => {
  const collection = collectionRegistry.find(({ id }) => id === "products")!;
  const table = parseCsv("Title,Price,Stock\nConsultation,349.999,\nPlan,349.99,0\nClass,350,2\nBook,34,2.5\nPen,2,-1");
  const preview = previewImport(table, collection, autoMapColumns(table.headers, collection));
  assert.deepEqual(preview.issues.map(({ field, row }) => [field, row]), [["Price", 2], ["Inventory", 5], ["Inventory", 6]]);
  assert.deepEqual(preview.rows.slice(0, 3).map(row => [row.price, row.inventory]), [["349.999", 0], [349.99, 0], [350, 2]]);
  assert.match(productImport("USD").fieldCopy.inventory.help, /imports as 0/);
});

test("CSV promotion codes match both existing mixed-case promotions and each other", () => {
  const collection = collectionRegistry.find(({ id }) => id === "discount-codes")!;
  const table = parseCsv("Code,Discount type\nLAUNCH,percentage\n Straße ,percentage\nSTRASSE,percentage");
  const preview = previewImport(table, collection, autoMapColumns(table.headers, collection), [{ ...record, values: { code: " Launch " } }]);
  assert.deepEqual(preview.rows.map(row => row.code), ["LAUNCH", "STRASSE", "STRASSE"]);
  assert.deepEqual(preview.issues.map(({ field, row }) => [field, row]), [["Code", 2], ["Code", 4]]);
});

test("the stock message distinguishes a pending edit from a saved hold and a live preorder", () => {
  assert.match(inventoryGuidance(record, record), /^1 available now. This draft holds back 4 of 5 published units/);
  const change = (inventory: number) => ({ ...record, values: { ...record.values, inventory } });
  assert.match(inventoryGuidance(change(3), record), /1 available now.*limit to 3 immediately/);
  assert.match(inventoryGuidance(change(8), record), /limit to 5 immediately. Publish to sell all 8/);
  assert.match(inventoryGuidance(change(0), record), /Saving 0 stops sales immediately.*choose Out of stock or Pre-order/);
  assert.match(inventoryGuidance(record, { ...record, liveValues: { availability: "preorder" } }), /Pre-orders/);
});
