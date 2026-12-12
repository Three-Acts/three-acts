import assert from "node:assert/strict";
import test from "node:test";
import { mockCmsBackend } from "../src/cms/mock-adapter.ts";

test("an editor can correct invalid locale settings and save two language variants independently", async () => {
  Object.defineProperty(globalThis, "window", { configurable: true, value: { setTimeout: globalThis.setTimeout.bind(globalThis) } });
  const { data } = mockCmsBackend;
  const [settings] = (await data.listRecords("site-settings", { limit: 1 })).records;
  const pending = { ...settings, values: { ...settings.values, locale: "zh__TW", faqLanguages: "fr, de" } };
  await assert.rejects(data.saveRecord("site-settings", pending), /supported language code/);
  pending.values.locale = "zh_Hant_TW";
  const corrected = await data.saveRecord("site-settings", pending);
  assert.equal(corrected.values.faqLanguages, "fr, de");
  assert.equal(corrected.values.locale, "zh_Hant_TW");

  const [original] = (await data.listRecords("faqs", { publishStatus: "published", limit: 1 })).records;
  const values = { ...original.values, translationOf: original.id, language: "fr", question: "Quand ?", answer: "Maintenant." };
  const first = await data.createRecord("faqs", values);
  await assert.rejects(data.createRecord("faqs", { ...values, language: "FR" }), /already exists/);
  const second = await data.createRecord("faqs", { ...values, language: "de", question: "Wann?", answer: "Jetzt." });
  await data.setPublishStatus("faqs", [first.id], "queued_to_publish");
  await data.publishQueued("faqs");
  assert.equal((await data.getRecord("faqs", first.id)).liveValues?.language, "fr");
  assert.equal((await data.getRecord("faqs", second.id)).liveValues, null);
  assert.deepEqual((await data.getRecord("faqs", original.id)).liveValues, original.liveValues);
});
