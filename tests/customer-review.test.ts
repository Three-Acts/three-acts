import assert from "node:assert/strict";
import test from "node:test";
import type { CustomerDataReview } from "../src/cms/types.ts";
import { createMockPeople } from "../src/cms/mock-people.ts";
import { createRestCmsBackend } from "../src/cms/rest-backend.ts";
import { canConfirm, reconcileReview, reviewNote } from "../src/components/people/customer-review.ts";

const review: CustomerDataReview = {
  customerId: "customer-001",
  email: "nia@example.com",
  disabledAccountId: "login-001",
  profile: { modifiedAt: "v1", fields: [{ label: "Phone", value: "+27825550142" }] },
  submissions: [{ id: "form-001", modifiedAt: "v1", form: "contact", submittedAt: "2026-10-01", fields: ["Message"] }],
  orders: [{ id: "order-001", modifiedAt: "v1" }]
};
const choices = { profile: "keep", submissions: "followUp" } as const;

test("an imported mock customer stays reviewable after login removal", async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: { setTimeout } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else Reflect.deleteProperty(globalThis, "window");
  });
  const mock = createMockPeople({ customers: [], orders: [], "form-submissions": [] });
  const { people: [person] } = await mock.importPeople([{ name: "Nia Roast", email: review.email }]);
  const query = { email: person.email, customerId: person.customerId };
  assert.ok(person.customerId);
  await assert.rejects(mock.reviewCustomerData!(query), { code: "validation" });
  await mock.personAction(person.id, "disable");
  const disabled = await mock.reviewCustomerData!(query);
  assert.equal(disabled.disabledAccountId, person.id);
  await mock.deletePerson(person.id);
  assert.deepEqual(await mock.reviewCustomerData!({ email: review.email }), { ...disabled, disabledAccountId: null });
});

test("a review posts the exact address in the body and never uses it in a URL", async () => {
  const query = { email: review.email, customerId: review.customerId };
  const backend = createRestCmsBackend({
    async apiFetch<T>(path: string, init?: RequestInit) {
      assert.equal(path, "/cms/people/data-review");
      assert.equal(init?.method, "POST");
      assert.deepEqual(JSON.parse(String(init.body)), query);
      return review as T;
    }
  });
  assert.equal(await backend.people?.reviewCustomerData?.(query), review);
});

test("rechecking keeps independent decisions and rejects edits with the same labels and count", () => {
  const updated = structuredClone(review);
  assert.deepEqual(reconcileReview(review, updated, choices), { changed: "", choices });
  updated.submissions![0].modifiedAt = "v2";
  const result = reconcileReview(review, updated, choices);
  assert.equal(result.changed, "Form submissions");
  assert.equal(result.choices.profile, "keep");
  assert.equal(result.choices.submissions, undefined);
  assert.equal(canConfirm(updated, result.choices), false);
  const replaced = reconcileReview(review, { ...review, disabledAccountId: "another-login" }, choices);
  assert.equal(replaced.choices.profile, undefined);
  assert.equal(replaced.choices.submissions, undefined);
  const order = reconcileReview(review, { ...review, orders: [{ id: "order-002", modifiedAt: "v1" }] }, choices);
  assert.deepEqual(order, { changed: "Orders", choices });
});

test("staff notes distinguish unavailable, outstanding, empty and decided scopes without copying contact details", () => {
  const note = reviewNote(review, choices, "Cedar House", "Today");
  assert.match(note, /Sign-in — Disabled/);
  assert.match(note, /1 email match · Needs follow-up/);
  assert.match(note, /1 linked · separate financial policy/);
  assert.doesNotMatch(note, /27825550142|nia@|order-001/);
  const missing = { ...review, orders: null, submissions: null, disabledAccountId: null };
  assert.ok(canConfirm(missing, { profile: "keep" }));
  const partial = reviewNote(missing, { profile: "keep" }, "Cedar House", "Today");
  assert.match(partial, /No login on file/);
  assert.equal(partial.match(/Unavailable · needs follow-up/g)?.length, 2);
  assert.match(partial, /Reviewed · follow-up needed/);
  assert.match(reviewNote(review, {}, "Cedar House", "Today"), /Undecided/);
  const empty = reviewNote({ ...review, orders: [], submissions: [] }, { profile: "keep" }, "Cedar House", "Today");
  assert.match(empty, /Review confirmed/);
  assert.match(empty, /No email matches/);
  assert.match(empty, /0 linked/);
});
