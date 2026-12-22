import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatCompensation } from "../src/lib/formatCompensation.ts";
import { listCtaLabel, showMobileSectionBar } from "../src/lib/listCta.ts";
import { deadlineInstant, deadlinePillState } from "../src/lib/deadline.ts";
import { formatListingCount } from "../src/lib/javlinListing.ts";
import { parseSavedListings, toggleSavedId } from "../src/lib/savedListings.ts";
import { PAGE_META, SITE_URL, canonicalUrl, normalizePath } from "../src/lib/seo.ts";
import { serializeJsonLd, webPageJsonLd } from "../src/lib/jsonLd.ts";
import { excludeOpportunityIds, uniqueOpportunities } from "../src/lib/opportunityDedupe.ts";
import { formatSectionHeading } from "../src/lib/sectionHeading.ts";
import { markRedirectPath } from "../src/lib/markRedirect.ts";
import { ICON_NAMES } from "../src/lib/iconNames.ts";
import { SECTION_TABS, SIDEBAR_NAV } from "../src/lib/sidebarNav.ts";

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

test("deadline pill follows the board rules", () => {
  const now = Date.parse("2026-12-21T10:00:00Z");
  const hours = 60 * 60 * 1000;
  const days = 24 * hours;

  assert.equal(deadlinePillState(null, now), null);
  assert.deepEqual(deadlinePillState(now + 4 * days, now), { label: "4 days left", tone: "open" });
  assert.deepEqual(deadlinePillState(now + 3 * days, now), { label: "3 days left", tone: "urgent" });
  assert.deepEqual(deadlinePillState(now + 2 * hours + 15 * 60 * 1000, now), {
    label: "2h 15m remaining",
    tone: "urgent",
  });
  assert.deepEqual(deadlinePillState(now - 1, now), { label: "Closed", tone: "closed" });
});

test("date-only deadlines end at the last second of that IST day", () => {
  const instant = deadlineInstant(null, "2026-12-31");
  assert.equal(new Date(instant!).toISOString(), "2026-12-31T18:29:59.000Z");
  assert.equal(deadlineInstant(null, null), null);
});

test("result counter uses honest loading, filtered and singular labels", () => {
  const countNoun = { one: "open internship", many: "open internships" };
  assert.equal(
    formatListingCount({ loading: true, filtered: false, visibleCount: 0, openTotal: 0, countNoun }),
    "Loading listings…"
  );
  assert.equal(
    formatListingCount({ loading: false, filtered: false, visibleCount: 1, openTotal: 1, countNoun }),
    "1 open internship"
  );
  assert.equal(
    formatListingCount({ loading: false, filtered: false, visibleCount: 12, openTotal: 12, countNoun }),
    "12 open internships"
  );
  assert.equal(
    formatListingCount({ loading: false, filtered: true, visibleCount: 3, openTotal: 12, countNoun }),
    "3 of 12 shown"
  );
});

test("save toggle adds, removes and recovers from bad stored data", () => {
  assert.deepEqual(toggleSavedId([], "op-1"), ["op-1"]);
  assert.deepEqual(toggleSavedId(["op-1", "op-2"], "op-2"), ["op-1"]);
  assert.deepEqual(parseSavedListings(null), []);
  assert.deepEqual(parseSavedListings("not json"), []);
  assert.deepEqual(parseSavedListings('{"a":1}'), []);
  assert.deepEqual(parseSavedListings('["a", "", 2, "b"]'), ["a", "b"]);
});

test("route SEO metadata is canonical, unique and within search snippet limits", () => {
  assert.equal(normalizePath("/internships"), "/opportunities/internships");
  assert.equal(normalizePath("/certifications"), "/opportunities/certifications");
  assert.equal(normalizePath("/circle/?tab=people"), "/circle");
  assert.equal(canonicalUrl("/research"), `${SITE_URL}/opportunities/research`);

  const entries = Object.entries(PAGE_META);
  assert.ok(entries.length >= 5);
  assert.equal(new Set(entries.map(([, meta]) => meta.title)).size, entries.length);
  for (const [path, meta] of entries) {
    assert.equal(normalizePath(path), path);
    assert.ok(meta.title.length > 0 && meta.title.length <= 60, `title too long for ${path}`);
    assert.ok(meta.description.length > 0 && meta.description.length <= 160, `description too long for ${path}`);
  }
});

test("page JSON-LD only describes routes with authored metadata", () => {
  assert.equal(webPageJsonLd("/about-unknown"), null);
  const page = webPageJsonLd("/internships");
  assert.ok(page);
  assert.equal(page["@type"], "WebPage");
  assert.equal(page.url, `${SITE_URL}/opportunities/internships`);
  assert.equal(page.name, PAGE_META["/opportunities/internships"].title);
  assert.equal(webPageJsonLd("/") !== null, false);
  assert.ok(!serializeJsonLd({ name: "</script><script>alert(1)</script>" }).includes("</script>"));
});

test("sitemap and robots point at the configured site origin", () => {
  const sitemap = readFileSync(new URL("../public/sitemap.xml", import.meta.url), "utf8");
  const robots = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");
  const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]));
  for (const path of Object.keys(PAGE_META)) {
    assert.ok(locs.has(canonicalUrl(path)), `sitemap missing ${path}`);
  }
  assert.ok(locs.has(`${SITE_URL}/`));
  assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
});

test("listing CTA label follows the current section route", () => {
  assert.equal(listCtaLabel("/"), "List your event");
  assert.equal(listCtaLabel("/events"), "List your event");
  assert.equal(listCtaLabel("/circle"), "List your event");
  assert.equal(listCtaLabel("/opportunities/internships"), "List your internship");
  assert.equal(listCtaLabel("/opportunities/certifications"), "List your certification");
  assert.equal(listCtaLabel("/opportunities/competitions"), "List your competition");
  assert.equal(listCtaLabel("/opportunities/research"), "List your research");
  assert.equal(listCtaLabel("/opportunities/abc-123"), "List your event");
});

test("phone bottom section bar hides on full-screen flows and detail apply pages", () => {
  assert.equal(showMobileSectionBar("/"), true);
  assert.equal(showMobileSectionBar("/opportunities/internships"), true);
  assert.equal(showMobileSectionBar("/circle/me"), true);
  assert.equal(showMobileSectionBar("/login"), false);
  assert.equal(showMobileSectionBar("/signup"), false);
  assert.equal(showMobileSectionBar("/join"), false);
  assert.equal(showMobileSectionBar("/apply/op-1"), false);
  assert.equal(showMobileSectionBar("/resumes"), false);
  assert.equal(showMobileSectionBar("/opportunities/abc-123"), false);
});

test("phone section bar pins below the navbar and offsets home and section content", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(css, /\.section-tabs-bar,\s*\.circle-root \.section-tabs-bar\s*\{[^}]*position: fixed !important;[^}]*top: 4rem !important;/);
  assert.match(css, /\.shell-sections,\s*\.homepage-canvas\s*\{[^}]*padding-top: calc\(4rem \+ var\(--section-bar-h/);
  assert.doesNotMatch(css, /\.section-tabs-heading\s*\{[^}]*display: flex/);
});

test("old MARK routes map to the profile (or login when signed out)", () => {
  // The redirect target the app computes for /mark: the signed-in student's own
  // CIRCLE profile, where the record workspace now lives.
  assert.equal(markRedirectPath("user-1"), "/circle/user-1");
  assert.equal(markRedirectPath(null), "/login");
  // Deep links to the old page keep working by landing on the profile.
  assert.equal(markRedirectPath("user-1", "/mark#achievements"), "/circle/user-1");
});

test("nav no longer contains a MARK entry and the pack icon module is sound", () => {
  const nav = readFileSync(new URL("../src/lib/sidebarNav.ts", import.meta.url), "utf8");
  assert.ok(!/href: "\/mark"/.test(nav), "sidebar still links /mark");
  const footer = readFileSync(new URL("../src/components/Footer.tsx", import.meta.url), "utf8");
  assert.ok(!footer.includes('"/mark"'), "footer still links /mark");

  assert.ok(ICON_NAMES.includes("internships"));
  assert.ok(ICON_NAMES.includes("achievements"));
  assert.ok(!ICON_NAMES.includes("home"), "Home is intentionally not in the pack");
  // Every section tab and sidebar item either uses a pack icon or its existing glyph.
  for (const tab of SECTION_TABS) {
    assert.ok(tab.pack === undefined || ICON_NAMES.includes(tab.pack), `bad pack icon on tab ${tab.id}`);
  }
  for (const item of SIDEBAR_NAV) {
    assert.ok(item.pack === undefined || ICON_NAMES.includes(item.pack), `bad pack icon on ${item.label}`);
  }
});
