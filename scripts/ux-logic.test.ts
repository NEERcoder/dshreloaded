import test from "node:test";
import assert from "node:assert/strict";
import { formatCompensation } from "../src/lib/formatCompensation.ts";
import { excludeOpportunityIds, uniqueOpportunities } from "../src/lib/opportunityDedupe.ts";
import { formatSectionHeading } from "../src/lib/sectionHeading.ts";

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

test("formats section headings with milestone labels and safe fallbacks", () => {
  const cases: Array<[number, string]> = [
    [0, "Internships"],
    [1, "1 open internship"],
    [9, "9 open internships"],
    [10, "10+ open internships"],
    [24, "10+ open internships"],
    [25, "25+ open internships"],
    [99, "50+ open internships"],
    [100, "100+ open internships"],
    [108, "100+ open internships"],
    [5000, "5000+ open internships"],
  ];

  for (const [count, expected] of cases) {
    assert.equal(formatSectionHeading("internships", count), expected);
  }

  assert.equal(formatSectionHeading("internships", null), "Internships");
  assert.equal(formatSectionHeading("internships", undefined), "Internships");
  assert.equal(formatSectionHeading("internships", Number.NaN), "Internships");
  assert.equal(formatSectionHeading("certifications", 1), "1 certification");
  assert.equal(formatSectionHeading("events", 1), "1 event");
  assert.equal(formatSectionHeading("all"), "Home");
  assert.equal(formatSectionHeading("circle"), "Connect with like-minded people");
});
