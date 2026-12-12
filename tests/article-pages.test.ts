import assert from "node:assert/strict";
import test from "node:test";
import { CmsError } from "../src/cms/types";
import type { CmsCollectionSummary, CmsDataAdapter, CmsRecord, CmsStorageAdapter, ListRecordsOptions, ListRecordsResult } from "../src/cms/types";
import { createWorkspaceController } from "../src/workspace/controller";
import { articlePageSize } from "../src/workspace/article-pages";

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

async function fixture(enabled = true) {
  const articles = { id: "articles", label: "Articles", count: 31, fields: [], listColumns: [], titleField: "title", queuedCount: 0 } as unknown as CmsCollectionSummary;
  const rows = Array.from({ length: 31 }, (_, i): CmsRecord => ({
    id: String(i), modifiedAt: "v1", createdAt: "v1", publishStatus: i === 3 ? "draft" : "published",
    values: { title: "Article " + i }, liveValues: { title: "Article " + i }
  }));
  const queries: ListRecordsOptions[] = [];
  const touched: string[][] = [];
  const data = {
    listCollections: async () => [articles],
    listRecords: async (_id: string, options: ListRecordsOptions = {}): Promise<ListRecordsResult> => {
      queries.push(options);
      const matching = rows.filter((row) => (!options.publishStatus || options.publishStatus === row.publishStatus) &&
        (!options.search || String(row.values.title).includes(options.search)));
      const offset = options.offset ?? 0;
      return { records: structuredClone(matching.slice(offset, offset + (options.limit ?? rows.length))), total: matching.length, articleCount: rows.length };
    },
    getRecord: async (_id: string, id: string) => structuredClone(rows.find((row) => row.id === id)),
    setPublishStatus: async (_id: string, ids: string[], status: CmsRecord["publishStatus"]) => {
      touched.push(ids);
      return rows.filter((row) => ids.includes(row.id)).map((row) => Object.assign(row, {
        publishStatus: status, modifiedAt: "v2", liveValues: status === "not_published" ? null : row.liveValues
      }));
    }
  } as unknown as CmsDataAdapter;
  const controller = createWorkspaceController({ data, storage: {} as CmsStorageAdapter }, undefined, { pagedArticles: enabled });
  const disconnect = controller.connect();
  const { collections, list } = controller.actions;
  collections.load();
  await settle();
  const stop = list.load("articles");
  await settle();
  const view = () => controller.views.list(controller.store.get());
  return { data, rows, queries, view, controller, list, touched, close: () => { stop(); disconnect(); } };
}

test("ordinary reads stay unpaged, pilot requests one page and searches the whole collection", async (t) => {
  const plain = await fixture(false);
  t.after(plain.close);
  assert.deepEqual(plain.queries, [{}]);
  assert.equal(plain.view().filteredRecords.length, 31);
  const { list, view, queries, close } = await fixture();
  t.after(close);
  assert.equal(queries.length, 1);
  assert.equal(queries[0].limit, articlePageSize);
  list.loadPage(15);
  await settle();
  list.setSearch("Article");
  list.setSearch("Article 30");
  assert.equal(view().search, "Article 30");
  assert.equal(view().isLoading, true);
  await new Promise((resolve) => setTimeout(resolve, 210));
  assert.equal(queries.length, 3);
  assert.equal(queries.at(-1)?.offset, 0);
  assert.equal(view().articlePage?.total, 1);
  assert.equal(view().filteredRecords[0].id, "30");
  assert.equal(view().collection?.count, 31);
});

test("page checkbox leaves off-page picks intact, status responses update those snapshots, query changes announce clearing", async (t) => {
  const { list, view, controller, touched, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.loadPage(15);
  await settle();
  list.toggleSelectAll(true);
  assert.equal(view().selectedRecords.length, 16);
  list.toggleSelectAll(false);
  assert.deepEqual([...view().selectedIds], ["1"]);
  list.toggleSelected("17");
  await list.updateStatus("not_published");
  assert.deepEqual(touched, [["1", "17"]]);
  assert.equal(view().selectedRecords.length, 2);
  assert.ok(view().selectedRecords.every((row) => !row.liveValues && row.modifiedAt === "v2"));
  list.setSort("name-asc");
  await settle();
  assert.equal(view().selectedRecords.length, 0);
  assert.equal(controller.store.get().notice, "Selection cleared");
  controller.actions.clearNotice();
  list.toggleSelected("1");
  list.setStatus("draft");
  await settle();
  assert.equal(view().articlePage?.total, 1);
  assert.equal(view().selectedIds.size, 0);
  assert.equal(controller.store.get().notice, "Selection cleared");
});

test("a changed live snapshot prevents confirmation, and an interrupted confirmation never acts on a new selection", async (t) => {
  const { list, view, rows, controller, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.loadPage(15);
  await settle();
  list.toggleSelected("16");
  rows[1].liveValues = null;
  let calls = 0;
  list.reviewSelection(view().selectedRecords, () => { calls++; });
  await settle();
  assert.equal(calls, 0);
  assert.match(controller.store.get().error ?? "", /changed/);
  assert.deepEqual([...view().selectedIds], ["16"]);
  list.reviewSelection(view().selectedRecords, () => { calls++; });
  list.toggleSelected("17");
  await settle();
  assert.equal(calls, 0);
  list.reviewSelection(view().selectedRecords, () => { calls++; });
  await settle();
  assert.equal(calls, 1);
});

test("discard racing pages, offer retry without old rows, clamp a shrinking last page", async (t) => {
  const { list, view, rows, data, close } = await fixture();
  t.after(close);
  const original = data.listRecords;
  let resolve!: (result: ListRecordsResult) => void;
  data.listRecords = () => new Promise((done) => { resolve = done; });
  list.loadPage(15);
  data.listRecords = original;
  list.setStatus("draft");
  await settle();
  resolve({ records: [rows[15]], total: rows.length, articleCount: rows.length });
  await settle();
  assert.equal(view().filteredRecords[0].id, "3");
  list.resetView();
  await settle();
  data.listRecords = async () => { throw new Error("Interrupted"); };
  list.loadPage(30);
  await settle();
  assert.equal(view().articlePage?.error, "Interrupted");
  assert.deepEqual(view().filteredRecords, []);
  data.listRecords = original;
  rows.pop();
  list.loadPage(view().articlePage!.offset);
  await settle();
  assert.equal(view().articlePage?.offset, 15);
  assert.equal(view().articlePage?.total, 30);
  assert.equal(view().articlePage?.error, null);
  assert.equal(view().filteredRecords[0].id, "15");
});

test("a switch to a different collection cancels the pending article read and clears its page state", async (t) => {
  const { list, view, controller, rows, data, close } = await fixture();
  t.after(close);
  let resolve!: (result: ListRecordsResult) => void;
  data.listRecords = () => new Promise((done) => { resolve = done; });
  list.toggleSelectionMode();
  list.toggleSelectAll(true);
  list.loadPage(15);
  controller.actions.collections.select("authors");
  resolve({ records: [rows[15]], total: rows.length, articleCount: rows.length });
  await settle();
  assert.equal(view().articlePage, undefined);
  assert.equal(view().selectedIds.size, 0);
  assert.deepEqual(view().records, []);
});

test("after a bulk change the status filter drops off-page picks that no longer belong", async (t) => {
  const { list, view, touched, close } = await fixture();
  t.after(close);
  list.setStatus("published");
  await settle();
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.loadPage(15);
  await settle();
  list.toggleSelected("22");
  await list.updateStatus("not_published");
  assert.deepEqual(touched, [["1", "22"]]);
  assert.equal(view().articlePage?.total, 28);
  assert.equal(view().selectedIds.size, 0);
  assert.equal(view().selectedRecords.length, 0);
  assert.ok(view().filteredRecords.every((row) => row.publishStatus === "published"));
});

test("a retry cannot update deselected articles or act on an outdated live snapshot", async (t) => {
  const { list, view, rows, touched, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.toggleSelected("2");
  list.toggleSelected("2");
  await list.updateStatus("draft", ["1", "2"]);
  assert.deepEqual(touched, []);
  rows[1].liveValues = null;
  await list.updateStatus("not_published", ["1"]);
  assert.deepEqual(touched, []);
  assert.equal(view().selectedIds.size, 0);
});

const refusal = () => new CmsError("validation", "A slug is required.", {
  details: { records: [{ id: "1", title: "Article 1", message: "A slug is required." }] }
});

for (const enabled of [true, false]) {
  test(`the ${enabled ? "paged" : "ordinary"} refusal retry is scoped to one unchanged selection`, async (t) => {
    const { list, view, data, rows, touched, close } = await fixture(enabled);
    t.after(close);
    const apply = data.setPublishStatus;
    data.setPublishStatus = async (collection, ids, status) => {
      if (ids.includes("1")) throw refusal();
      return apply(collection, ids, status);
    };
    list.toggleSelectionMode();
    list.toggleSelected("1");
    list.toggleSelected("2");
    await list.updateStatus("queued_to_publish");
    const first = view().bulkIssue!;
    assert.deepEqual(first.otherIds, ["2"]);
    list.toggleSelected("2");
    assert.equal(view().bulkIssue, null);
    await list.retryBulkIssue(first);
    list.toggleSelected("2");
    await list.retryBulkIssue(first);
    assert.deepEqual(touched, []);
    await list.updateStatus("queued_to_publish");
    const second = view().bulkIssue!;
    list.toggleSelectionMode();
    assert.equal(view().bulkIssue, null);
    await list.retryBulkIssue(second);
    assert.deepEqual(touched, []);
    list.toggleSelectionMode();
    list.toggleSelected("1");
    list.toggleSelected("2");
    await list.updateStatus("queued_to_publish");
    if (enabled) {
      rows[2].modifiedAt = "v2";
      await list.retryBulkIssue(view().bulkIssue!);
      assert.equal(view().bulkIssue, null);
      assert.deepEqual(touched, []);
      assert.deepEqual([...view().selectedIds], ["1"]);
      list.toggleSelected("2");
      await list.updateStatus("queued_to_publish");
    }
    await list.retryBulkIssue(view().bulkIssue!);
    assert.deepEqual(touched, [["2"]]);
    assert.equal(view().bulkIssue, null);
  });
}

test("a late status refusal cannot recreate a cancelled selection's retry", async (t) => {
  const { list, view, data, close } = await fixture();
  t.after(close);
  let reject!: (error: Error) => void;
  data.setPublishStatus = () => new Promise((_resolve, fail) => { reject = fail; });
  list.toggleSelectionMode();
  list.toggleSelectAll(true);
  const attempt = list.updateStatus("queued_to_publish");
  await settle();
  list.toggleSelectionMode();
  reject(refusal());
  await attempt;
  assert.equal(view().bulkIssue, null);
});

test("publish refresh keeps unchanged checks across pages and removes changed, withdrawn or missing articles before requeue", async (t) => {
  const { list, view, data, rows, controller, touched, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  for (const id of ["1", "2", "3", "4", "5"]) list.toggleSelected(id);
  list.loadPage(15);
  await settle();
  list.toggleSelected("16");
  await list.refresh();
  assert.deepEqual([...view().selectedIds], ["1", "2", "3", "4", "5", "16"]);
  assert.equal(controller.store.get().notice, null);
  rows[1].modifiedAt = "v2";
  rows[2].liveValues = null;
  rows[5].values.title = "Changed within one timestamp";
  const fetch = data.getRecord;
  data.getRecord = async (collection, id) => {
    if (id === "4") throw new CmsError("not_found", "Deleted");
    return fetch(collection, id);
  };
  await list.refresh();
  assert.deepEqual([...view().selectedIds], ["3", "16"]);
  assert.deepEqual(view().selectedRecords.map((row) => row.id), ["3", "16"]);
  assert.equal(view().articlePage?.offset, 15);
  assert.match(JSON.stringify(controller.store.get().notice), /4 changed or deleted articles/);
  await list.updateStatus("queued_to_publish");
  assert.deepEqual(touched, [["3", "16"]]);
});

test("a failed publish recheck blocks writes until Retry revalidates off-page checks", async (t) => {
  const { list, view, data, rows, touched, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.loadPage(15);
  await settle();
  list.toggleSelected("16");
  const fetch = data.getRecord;
  data.getRecord = async () => { throw new CmsError("unavailable", "Offline"); };
  await list.refresh();
  assert.ok(view().articlePage?.error);
  assert.equal(view().articlePage?.needsReview, true);
  await list.updateStatus("queued_to_publish");
  assert.deepEqual(touched, []);
  rows[1].publishStatus = "not_published";
  data.getRecord = fetch;
  list.loadPage(15);
  await settle();
  assert.equal(view().articlePage?.error, null);
  assert.deepEqual([...view().selectedIds], ["16"]);
  await list.updateStatus("queued_to_publish");
  assert.deepEqual(touched, [["16"]]);
});

test("a page revisit never silently adopts a newly edited checked record", async (t) => {
  const { list, view, rows, close } = await fixture();
  t.after(close);
  list.toggleSelectionMode();
  list.toggleSelected("1");
  list.loadPage(15);
  await settle();
  rows[1].values.title = "Changed";
  list.loadPage(0);
  await settle();
  assert.equal(view().selectedIds.size, 0);
  assert.equal(view().filteredRecords[1].values.title, "Changed");
});
