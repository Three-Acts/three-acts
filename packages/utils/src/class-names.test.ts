import assert from "node:assert/strict";
import test from "node:test";
import { cn } from "./class-names";

test("CMS heading size survives merging with its text color", () => {
  const classes = cn("truncate text-title font-semibold", "text-cms-text").split(" ");
  assert.ok(classes.includes("text-title"));
  assert.ok(classes.includes("text-cms-text"));
  const overridden = cn("text-title text-cms-text", "text-ui text-cms-muted").split(" ");
  assert.ok(!overridden.includes("text-title"));
  assert.ok(overridden.includes("text-ui"));
  assert.ok(overridden.includes("text-cms-muted"));
});
