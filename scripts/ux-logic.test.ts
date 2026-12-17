import test from "node:test";
import assert from "node:assert/strict";
import { formatCompensation } from "../src/lib/formatCompensation.ts";
import { excludeOpportunityIds, uniqueOpportunities } from "../src/lib/opportunityDedupe.ts";

test("formats numeric compensation with the existing INR convention", () => {
  assert.equal(formatCompensation(50000), "₹50,000");
  assert.equal(formatCompensation("50000"), "₹50,000");
});

test("preserves explicitly written compensation values", () => {
  assert.equal(formatCompensation("₹10,000 / month"), "₹10,000 / month");
  assert.equal(formatCompensation("Competitive"), "Competitive");
  assert.equal(formatCompensation("Unpaid"), "Unpaid");
});

test("uses honest fallbacks", () => {
  assert.equal(formatCompensation(null), "Not disclosed");
  assert.equal(formatCompensation(""), "Not disclosed");
  assert.equal(formatCompensation("0"), "Unpaid");
});

test("deduplicates by stable opportunity ID", () => {
  const rows = [{ id: "a" }, { id: "a" }, { id: "b" }];
  assert.deepEqual(uniqueOpportunities(rows), [{ id: "a" }, { id: "b" }]);
});

test("excludes Trending IDs from another view without merging different IDs", () => {
  const rows = [{ id: "a", title: "Role" }, { id: "b", title: "Role" }];
  assert.deepEqual(excludeOpportunityIds(rows, ["a"]), [{ id: "b", title: "Role" }]);
});
