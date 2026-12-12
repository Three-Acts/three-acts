import assert from "node:assert/strict";
import { test } from "node:test";
import type { CmsField, CmsRecord } from "../src/cms/types";
import { canDeleteEditorRecord, orderEditorFields, orderRefundSummary } from "../src/lib/order-editor";

const trackingNumber = { key: "trackingNumber", type: "text", label: "Tracking number" } as const;
const paymentAttemptId = { key: "paymentAttemptId", type: "readonly", label: "Payment attempt ID" } as const;
const statuses = ["pending", "paid", "fulfilled", "shipped", "refunded", "cancelled"];
const fields: CmsField[] = [
  { key: "paymentStatus", type: "select", label: "Payment status", options: [] },
  { key: "status", type: "select", label: "Order status", options: statuses.map((value) => ({ label: value, value })) },
  trackingNumber,
  { key: "refundedTotal", type: "number", label: "Amount refunded", readOnly: true },
  paymentAttemptId
];

function order(values: CmsRecord["values"] = {}): CmsRecord {
  return { id: "order-1", values, publishStatus: "not_published", createdAt: "", modifiedAt: "" };
}

function field(key: string, savedStatus?: string): CmsField | undefined {
  return orderEditorFields("orders", fields, savedStatus).find((candidate) => candidate.key === key);
}

test("provider-backed orders hide deletion without affecting other records", () => {
  const providerOrder = order({ paymentAttemptId: "fc831fc5-5052-4374-befd-ec2944668cf3" });
  assert.equal(canDeleteEditorRecord("orders", providerOrder), false);
  assert.equal(canDeleteEditorRecord("orders", order()), true);
  assert.equal(canDeleteEditorRecord("orders", order({ paymentAttemptId: "" })), true);
  assert.equal(canDeleteEditorRecord("articles", providerOrder), true);
});

test("legacy order editors retain editable payment and status fields without a bogus payment attempt ID", () => {
  assert.equal(field("paymentStatus"), fields[0]);
  assert.equal(field("status"), fields[1]);
  assert.equal(field("paymentAttemptId"), undefined);
});

test("delivery orders separate fulfilment from billing while digital orders retain their original fields", () => {
  const addresses: CmsField[] = [
    { key: "shippingTotal", type: "number", label: "Shipping" },
    { key: "shippingName", type: "text", label: "Shipping name" },
    { key: "billingName", type: "text", label: "Billing name", readOnly: true }
  ];
  assert.deepEqual(orderEditorFields("orders", addresses), addresses.slice(0, 2));
  const [cost, recipient, payer] = orderEditorFields("orders", addresses, "paid", undefined, true);
  assert.equal(cost.editorSection, undefined);
  assert.equal(recipient.editorSection, "Delivery address");
  assert.equal(recipient.readOnly, true);
  assert.equal(payer.editorSection, "Billing address");
});

test("provider-backed order editors lock payment while retaining tracking and allowed fulfilment", () => {
  assert.equal(field("paymentStatus", "paid")?.readOnly, true);
  assert.equal(field("paymentAttemptId", "paid"), paymentAttemptId);
  assert.equal(field("trackingNumber", "paid"), trackingNumber);
  const paid = field("status", "paid");
  assert.ok(paid?.type === "select");
  assert.deepEqual(paid.options.map(({ value }) => value), ["paid", "fulfilled", "shipped"]);
  const fulfilled = field("status", "fulfilled");
  assert.ok(fulfilled?.type === "select");
  assert.deepEqual(fulfilled.options.map(({ value }) => value), ["fulfilled", "shipped"]);
  assert.equal(field("status", "shipped")?.readOnly, true);
});

test("verified refunds lock the returned amount and show remaining payment without a field on unaffected orders", () => {
  assert.equal(field("refundedTotal"), undefined);
  assert.equal(field("refundedTotal", "paid"), undefined);
  const summary = orderRefundSummary(order({ currency: "ZAR", total: 12, refundedTotal: 2.93 }));
  const returned = orderEditorFields("orders", fields, "paid", summary).find(f => f.key === "refundedTotal");
  assert.equal(returned?.readOnly, true);
  assert.match(returned?.helpText ?? "", /Net paid ZAR 9\.07/);
  assert.equal(field("paymentStatus", "refunded")?.readOnly, true);
  assert.equal(field("status", "refunded")?.readOnly, true);
});
