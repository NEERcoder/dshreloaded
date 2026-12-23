import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatCompensation } from "../src/lib/formatCompensation.ts";
import { listCtaLabel, showMobileSectionBar } from "../src/lib/listCta.ts";
import { adjacentSectionHref, swipeDirection } from "../src/lib/sectionSwipe.ts";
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
import { mergeSavedIds, unsyncedSavedIds } from "../src/lib/savedListings.ts";
import {
  badgeCriteriaText,
  countEarnedBadges,
  earnedBadgesForUser,
  evaluateBadge,
  evaluateBadges,
  validateBadgeDraft,
  type BadgeRecord,
  type BadgeStats,
} from "../src/lib/badges.ts";
import {
  applicationPill,
  awaitingResult,
  buildDashboardSteps,
  monogramFor,
  pickNextDeadline,
  registrationStatus,
  summarizeSteps,
} from "../src/lib/dashboard.ts";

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

test("dashboard monograms condense names to 2–3 recognisable letters", () => {
  assert.equal(monogramFor("DJ Hack Comp"), "DHC");
  assert.equal(monogramFor("IIM Ahmedabad"), "IA");
  assert.equal(monogramFor("Google"), "GO");
  assert.equal(monogramFor("University of Delhi"), "UD");
  assert.equal(monogramFor("   "), "JV");
});

test("dashboard picks the soonest open deadline and ignores closed or undated entries", () => {
  const now = Date.UTC(2026, 0, 10);
  const reg = (id: string, deadlineAt: string | null, deadline: string | null = null) =>
    ({ registrationId: `r-${id}`, competitionId: `c-${id}`, title: `Comp ${id}`, organization: "Org", registrationType: "solo" as const, deadline, deadlineAt });
  const picked = pickNextDeadline(
    [reg("a", "2026-01-20T00:00:00Z"), reg("b", "2026-01-05T00:00:00Z"), reg("c", null), reg("d", "2026-01-15T00:00:00Z")],
    now
  );
  assert.equal(picked?.id, "c-d");
  assert.equal(pickNextDeadline([reg("a", "2026-01-05T00:00:00Z")], now), null);
  assert.equal(pickNextDeadline([], now), null);
});

test("dashboard lists closed entries as awaiting result", () => {
  const now = Date.UTC(2026, 0, 10);
  const rows = [
    { registrationId: "1", competitionId: "c1", title: "Open", organization: "Org", registrationType: "solo" as const, deadline: null, deadlineAt: "2026-02-01T00:00:00Z" },
    { registrationId: "2", competitionId: "c2", title: "Done", organization: "Org", registrationType: "team" as const, deadline: null, deadlineAt: "2026-01-01T00:00:00Z" },
  ];
  assert.deepEqual(awaitingResult(rows, now).map((r) => r.competitionId), ["c2"]);
});

test("dashboard status pills follow the shared deadline countdown", () => {
  assert.deepEqual(registrationStatus("open"), { label: "Open", pill: "live" });
  assert.deepEqual(registrationStatus("urgent"), { label: "Closing soon", pill: "soon" });
  assert.deepEqual(registrationStatus("closed"), { label: "Closed", pill: "neutral" });
  assert.deepEqual(registrationStatus("none"), { label: "Registered", pill: "review" });
  assert.deepEqual(applicationPill("shortlisted"), { label: "Shortlisted", pill: "won" });
  assert.deepEqual(applicationPill("unknown-status"), { label: "Submitted", pill: "neutral" });
});

test("dashboard next-up steps and strength ring share one count", () => {
  const profile = {
    fullName: "Rohan Mehta", collegeId: "c1", course: "B.Com", yearOfStudy: 2, graduationYear: 2028,
    gender: "Male", headline: "Case-comp regular", instagramHandle: "", phone: "",
  } as never;
  const complete = buildDashboardSteps({ profile, missingFields: [], hasPhoto: true, entryCount: 2, recordsCount: 1 });
  assert.deepEqual(summarizeSteps(complete), { done: 5, total: 5, percent: 100 });

  const fresh = buildDashboardSteps({
    profile: { ...profile, headline: "   " } as never,
    missingFields: ["Course"],
    hasPhoto: false,
    entryCount: 0,
    recordsCount: null,
  });
  assert.equal(fresh.length, 5);
  assert.equal(fresh.filter((s) => s.done).length, 0);
  assert.equal(summarizeSteps(fresh).percent, 0);
  assert.equal(fresh.find((s) => s.key === "fields")?.hint, "Add Course");
});

test("mobile dashboard shortcut sits in the phone top bar, not only the drawer", () => {
  const navbar = readFileSync(new URL("../src/components/Navbar.tsx", import.meta.url), "utf8");
  assert.match(navbar, /className=\{`phone-topbar__btn phone-topbar__dash/);
  assert.match(navbar, /href="\/dashboard"/);
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");
  assert.match(css, /\.phone-topbar__dash\.is-active\s*\{/);
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("DashboardTabs"));
  assert.ok(page.includes("CompetitionPreview"));
  assert.ok(!page.includes("Limited time"), "old dashboard CTA copy should be gone");
});

test("phone swipe helper reads horizontal flings and stops at the ends", () => {
  assert.equal(swipeDirection(-110, 12, 240), "next");
  assert.equal(swipeDirection(110, 12, 240), "prev");
  assert.equal(swipeDirection(-40, 4, 200), null, "short drags stay put");
  assert.equal(swipeDirection(-90, 80, 300), null, "vertical scrolls are ignored");
  assert.equal(swipeDirection(-160, 0, 900), null, "slow drags are ignored");
  assert.equal(adjacentSectionHref("/", "next"), "/opportunities/internships");
  assert.equal(adjacentSectionHref("/opportunities/internships", "prev"), "/");
  assert.equal(adjacentSectionHref("/", "prev"), null);
  assert.equal(adjacentSectionHref("/events", "next"), "/circle");
  assert.equal(adjacentSectionHref("/circle", "next"), null);
  assert.equal(adjacentSectionHref("/login", "next"), null);
});

test("phone section row sits in the fixed bottom bar, not the top bar", () => {
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  const phoneBlock = css.slice(css.lastIndexOf("@media (max-width: 767px)"));
  assert.match(phoneBlock, /\.section-tabs-nav\s*\{[^}]*display: none;/);
  assert.match(phoneBlock, /\.mobile-section-bar\s*\{[^}]*position: fixed;[^}]*bottom: 0;/);
  assert.match(phoneBlock, /body\s*\{[^}]*padding-bottom: calc\(56px \+ env\(safe-area-inset-bottom/);
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("MobileSectionBar"));
});

test("badge criteria evaluate against live activity counts", () => {
  const stats: BadgeStats = { competitions: 3, connections: 5, internships_applied: 1, records: 0 };
  assert.deepEqual(evaluateBadge({ criteriaMetric: "competitions", criteriaThreshold: 3 }, stats), {
    current: 3, target: 3, percent: 100, remaining: 0, earned: true,
  });
  assert.deepEqual(evaluateBadge({ criteriaMetric: "internships_applied", criteriaThreshold: 2 }, stats), {
    current: 1, target: 2, percent: 50, remaining: 1, earned: false,
  });
  assert.equal(evaluateBadge({ criteriaMetric: "connections", criteriaThreshold: 1 }, stats).earned, true);
  assert.equal(evaluateBadge({ criteriaMetric: "records", criteriaThreshold: 1 }, stats).earned, false);
  const negative = evaluateBadge({ criteriaMetric: "connections", criteriaThreshold: 4 }, { ...stats, connections: -2 });
  assert.equal(negative.current, 0);
  assert.equal(negative.percent, 0);
});

test("badge list sorts earned first, then admin order, and counts earned", () => {
  const base = { description: "", imageUrl: null, active: true, createdAt: "2026-01-01" };
  const badges: BadgeRecord[] = [
    { ...base, id: "b", name: "Connector", criteriaMetric: "connections", criteriaThreshold: 2, sortOrder: 2 },
    { ...base, id: "a", name: "Contestant", criteriaMetric: "competitions", criteriaThreshold: 5, sortOrder: 1 },
    { ...base, id: "c", name: "Applicant", criteriaMetric: "internships_applied", criteriaThreshold: 1, sortOrder: 3 },
  ];
  const evaluated = evaluateBadges(badges, { competitions: 5, connections: 0, internships_applied: 1, records: 0 });
  assert.deepEqual(evaluated.map((badge) => badge.id), ["a", "c", "b"]);
  assert.equal(countEarnedBadges(evaluated), 2);
});

test("badge criteria copy and draft validation follow the schema limits", () => {
  assert.equal(badgeCriteriaText("competitions", 1), "Enter 1 competition");
  assert.equal(badgeCriteriaText("competitions", 5), "Enter 5 competitions");
  assert.equal(badgeCriteriaText("connections", 10), "Connect with 10 students");
  assert.equal(badgeCriteriaText("internships_applied", 3), "Apply to 3 internships");
  assert.equal(badgeCriteriaText("records", 2), "Add 2 records to your profile");
  assert.equal(validateBadgeDraft({ name: "Rising Star", description: "Enter events", criteriaMetric: "competitions", criteriaThreshold: 3 }), null);
  assert.match(validateBadgeDraft({ name: "A", description: "", criteriaMetric: "competitions", criteriaThreshold: 3 }) ?? "", /at least 2/);
  assert.match(validateBadgeDraft({ name: "Rising Star", description: "", criteriaMetric: "followers", criteriaThreshold: 3 }) ?? "", /valid criteria/);
  assert.match(validateBadgeDraft({ name: "Rising Star", description: "", criteriaMetric: "connections", criteriaThreshold: 0 }) ?? "", /at least 1/);
  assert.match(validateBadgeDraft({ name: "Rising Star", description: "", criteriaMetric: "connections", criteriaThreshold: 2.5 }) ?? "", /whole number/);
});

test("badges feature is wired into the dashboard, admin and migration", () => {
  const dashboard = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const tabs = readFileSync(new URL("../src/components/dashboard/DashboardTabs.tsx", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/pages/AdminPage.tsx", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../supabase/migrations/023_badges.sql", import.meta.url), "utf8");
  assert.ok(tabs.includes('"badges"'), "dashboard tabs should include badges");
  assert.ok(dashboard.includes("BadgesPanel"), "dashboard should render the badges panel");
  assert.ok(admin.includes("BadgeManager"), "admin should render the badge manager");
  assert.ok(migration.includes("enable row level security"));
  assert.ok(migration.includes("public.is_admin()"));
  assert.ok(migration.includes("badge-images"));
});

test("saved listings merge keeps local order, appends server-only ids and dedupes", () => {
  assert.deepEqual(mergeSavedIds(["a", "b"], ["c", "b", "d"]), ["a", "b", "c", "d"]);
  assert.deepEqual(mergeSavedIds([], ["x"]), ["x"]);
  assert.deepEqual(mergeSavedIds(["a", "a", ""], []), ["a"]);
  assert.deepEqual(mergeSavedIds(["a"], ["a"]), ["a"]);
  assert.deepEqual(unsyncedSavedIds(["a", "c"], ["a", "b", "c", "b", ""]), ["b"]);
  assert.deepEqual(unsyncedSavedIds([], ["a", "a"]), ["a"]);
});

test("saved listings sync is wired with per-user RLS and account-aware hook", () => {
  const migration = readFileSync(new URL("../supabase/migrations/024_saved_listings.sql", import.meta.url), "utf8");
  const hook = readFileSync(new URL("../src/hooks/useSavedListings.ts", import.meta.url), "utf8");
  const access = readFileSync(new URL("../src/lib/savedListingsAccess.ts", import.meta.url), "utf8");
  assert.ok(migration.includes("enable row level security"));
  assert.ok(migration.includes("auth.uid() = user_id"));
  assert.ok(migration.includes("primary key (user_id, opportunity_id)"));
  assert.ok(!migration.includes("to anon"), "saved listings must not be readable anonymously");
  assert.ok(hook.includes("mergeSavedIds"));
  assert.ok(hook.includes("getSavedListingIds"));
  assert.ok(hook.includes("addSavedListingIds"));
  assert.ok(hook.includes("removeSavedListing"));
  assert.ok(access.includes('from(SAVED_TABLE)'));
  assert.equal((access.match(/\.from\(SAVED_TABLE\)/g) ?? []).length, 3, "read, add and remove should all be user-scoped");
});

test("earned badges for a user keep only active earned ones in admin order", () => {
  const base = { description: "", imageUrl: null, createdAt: "2026-01-01" };
  const badges: BadgeRecord[] = [
    { ...base, id: "b", name: "Connector", criteriaMetric: "connections", criteriaThreshold: 2, active: true, sortOrder: 2 },
    { ...base, id: "a", name: "Contestant", criteriaMetric: "competitions", criteriaThreshold: 5, active: true, sortOrder: 1 },
    { ...base, id: "c", name: "Retired", criteriaMetric: "records", criteriaThreshold: 1, active: false, sortOrder: 0 },
  ];
  assert.deepEqual(
    earnedBadgesForUser(badges, ["c", "b", "a", "missing"]).map((badge) => badge.id),
    ["a", "b"]
  );
  assert.deepEqual(earnedBadgesForUser(badges, []), []);
  assert.deepEqual(earnedBadgesForUser([], ["a"]), []);
});

test("public badges RPCs enforce profile visibility and admin-only earned counts", () => {
  const migration = readFileSync(new URL("../supabase/migrations/025_public_badges.sql", import.meta.url), "utf8");
  const access = readFileSync(new URL("../src/lib/badgesAccess.ts", import.meta.url), "utf8");
  const circle = readFileSync(new URL("../src/pages/CirclePage.tsx", import.meta.url), "utf8");
  const profile = readFileSync(new URL("../src/pages/StudentProfilePage.tsx", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/components/admin/BadgeManager.tsx", import.meta.url), "utf8");
  assert.ok(migration.includes("create or replace function public.get_public_student_badges"));
  assert.ok(migration.includes("create or replace function public.get_badge_earned_counts"));
  assert.ok(migration.includes("pr.is_public = true"), "public badges must be limited to public profiles");
  assert.ok(migration.includes("if not public.is_admin() then"), "earned counts must be admin-only");
  assert.ok(migration.includes("security definer"));
  assert.ok(!migration.includes("grant execute on function public.get_badge_earned_counts() to anon"));
  assert.ok(access.includes('rpc("get_public_student_badges"'));
  assert.ok(access.includes('rpc("get_badge_earned_counts"'));
  assert.ok(circle.includes("getPublicStudentBadges"));
  assert.ok(circle.includes("EarnedBadgeChips") || circle.includes("badges={earnedBadgesForUser"));
  assert.ok(profile.includes("EarnedBadgesSection"));
  assert.ok(admin.includes("getBadgeEarnedCounts"));
});
