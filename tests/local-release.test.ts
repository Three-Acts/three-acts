import assert from "node:assert/strict";
import { test } from "node:test";
import type { CmsCollectionSummary } from "../src/cms/types";
import { formatReleaseTime, releaseNotice, savedReleaseQueue } from "../src/components/workspace/local-release";

const collection: CmsCollectionSummary = {
  id: "articles", label: "Articles", tableName: "articles", titleField: "title",
  fields: [], listColumns: [], count: 1, queuedCount: 1
};

test("failed record save and dirty settings leave the editor open and never read or stage the queue", async () => {
  const signal = new AbortController().signal;
  const data = { listCollections: async () => assert.fail("read queue"), listRecords: async () => assert.fail("read records") };
  await assert.rejects(savedReleaseQueue(data, async () => false, signal), /resolve the open record/);
  await assert.rejects(savedReleaseQueue(data, async () => { throw new Error("Save your settings"); }, signal), /Save your settings/);
});

test("the saved queue is fetched after the pending save with the new timestamp and address change, and respects interruption", async () => {
  let saved = false;
  const data = {
    listCollections: async () => [collection],
    listRecords: async () => ({ records: [{
      id: "first", publishStatus: "queued_to_publish" as const, modifiedAt: saved ? "new" : "old", createdAt: "initial",
      values: { title: "Harvest", slug: "new", previousSlugs: '["old"]' }, liveValues: { slug: "old" }
    }], total: 1 })
  };
  const controller = new AbortController();
  const queue = await savedReleaseQueue(data, async () => { saved = true; }, controller.signal);
  assert.equal(queue[0].version.modifiedAt, "new");
  assert.match(queue[0].title, /\/blog\/old → \/blog\/new \(permanent redirect\)/);
  await assert.rejects(savedReleaseQueue(data, async () => controller.abort(), controller.signal), { name: "AbortError" });
});

test("launch time is independent of the browser time zone and manual publication explicitly clears the schedule", () => {
  const instant = "2027-01-01T07:00:00Z";
  assert.match(formatReleaseTime(instant, "Africa/Johannesburg"), /09:00 Johannesburg/);
  assert.match(formatReleaseTime(instant, "UTC"), /07:00 UTC/);
  const notice = releaseNotice({
    status: "superseded", revision: "one", titles: ["Harvest"], scheduledAt: instant, publishedAt: "2027-01-01T06:30:00Z"
  });
  assert.match(notice, /Published manually.*08:30 Johannesburg.*Schedule cleared/);
});
