import test from "node:test";
import { displayTeamCode, teamCodeForLookup } from "../src/lib/teamCode.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { formatCompensation } from "../src/lib/formatCompensation.ts";
import { listCtaLabel, showMobileSectionBar } from "../src/lib/listCta.ts";
import { adjacentSectionHref, swipeDirection } from "../src/lib/sectionSwipe.ts";
import { deadlineInstant, deadlinePillState, eventRegistrationClosed } from "../src/lib/deadline.ts";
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
  badgeRulesText,
  countEarnedBadges,
  earnedBadgesForUser,
  evaluateBadge,
  evaluateBadges,
  validateBadgeDraft,
  type BadgeRecord,
  type BadgeStats,
} from "../src/lib/badges.ts";
import {
  buildQuests,
  computeWeekStreak,
  levelInfo,
  newlyEarnedBadges,
  parseSeenBadgeIds,
} from "../src/lib/dashboardRewards.ts";
import {
  applicationPill,
  awaitingResult,
  buildDashboardSteps,
  monogramFor,
  pickNextDeadline,
  registrationStatus,
  summarizeSteps,
} from "../src/lib/dashboard.ts";
import { profileFormProgress, type DashboardFormState } from "../src/lib/dashboardForm.ts";
import { AVATAR_OUTPUT_SIZE, avatarCropLayout } from "../src/lib/avatarCrop.ts";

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

test("tickets and trending respect both event end and the IST registration cutoff", () => {
  const now = Date.parse("2027-01-01T00:00:00+05:30");
  const endsAt = "2027-01-03T12:00:00Z";
  const registrationDeadline = "2026-12-31";
  assert.equal(eventRegistrationClosed({ endsAt, registrationDeadline }, now), true);
  assert.equal(eventRegistrationClosed({ endsAt, registrationDeadline }, now - 2000), false);
  assert.equal(eventRegistrationClosed({ endsAt: "2026-12-30T14:00:00Z", registrationDeadline: "2027-01-04" }, now), true);
  assert.equal(eventRegistrationClosed({ endsAt: null, registrationDeadline: null }, now), false);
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
  assert.equal(webPageJsonLd("/")?.name, PAGE_META["/"].title);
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

test("mobile header keeps the logo, notifications and account without a second dashboard", () => {
  const navbar = readFileSync(new URL("../src/components/Navbar.tsx", import.meta.url), "utf8");
  const phone = navbar.slice(navbar.indexOf('<header className="phone-topbar'));
  assert.match(phone,/phone-topbar__logo[\s\S]*NotificationBell[\s\S]*AccountMenu/);
  assert.ok(!phone.includes('href="/dashboard"'));
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("dash-v2"));
  assert.ok(page.includes("BadgesPanel"));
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

import { exploreLinks, matchingSections, sections } from "../src/lib/discoveryLinks.ts";
import { activity, describeNotification, filterActivity, mapNotificationRow } from "../src/lib/notifications.ts";

test("four phone destinations keep six shortcuts above the dock and a stable compass", () => {
  const dock = readFileSync(new URL("../src/components/MobileSectionBar.tsx", import.meta.url), "utf8");
  assert.match(dock, /href="\/"[\s\S]*Home[\s\S]*Explore[\s\S]*href="\/circle"[\s\S]*href="\/dashboard"/);
  assert.ok(dock.includes("exploreLinks.map") && !dock.includes("showModal"));
  assert.deepEqual(exploreLinks.map(item=>item.href), ["/explore","/opportunities/internships","/opportunities/certifications","/opportunities/competitions","/opportunities/research","/events"]);
  assert.match(dock, /<Icon name="compass"/);
  const navbar = readFileSync(new URL("../src/components/Navbar.tsx",import.meta.url),"utf8");
  assert.ok(!navbar.includes("phone-topbar__dash"));
  const css = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
  assert.match(css,/\.phone-dock\s*\{[^}]*position:\s*fixed;[^}]*safe-area-inset-bottom/);
  assert.match(css,/body:has\(\.phone-dock\)[^{]*\{[^}]*padding-bottom:[^}]*safe-area-inset-bottom/);
});

test("Home combines hackathons with competitions and keeps the other Explore links", () => {
  const routes = sections.map(s=>s.href);
  assert.equal(new Set(routes).size,routes.length);
  for (const path of ["/crew","/pulse","/circle","/applications","/explore","/events",
    "/opportunities/internships","/opportunities/certifications","/opportunities/research","/opportunities/competitions"]) {
    assert.ok(routes.includes(path),path);
  }
  assert.ok(!routes.includes("/hackathons"));
  assert.equal(matchingSections("hackathon")[0].href,"/opportunities/competitions");
  assert.equal(matchingSections("  campus TOUR ")[0].href,"/college-videos");
  assert.equal(matchingSections("teammate")[0].href,"/crew");
  assert.equal(matchingSections("quiz")[0].href,"/assessments");
});

test("All inbox events have searchable details, clear actions and internal destinations", () => {
  const sql=readFileSync(new URL("../supabase/migrations/20261229170000_event_passes.sql",import.meta.url),"utf8");
  const check=sql.split("check (type in (")[1].split("))")[0];
  assert.deepEqual([...check.matchAll(/'([a-z_]+)'/g)].map(x=>x[1]).sort(),Object.keys(activity).sort());
  const destination = "12345678-1234-1234-1234-123456789012";
  const rows = Object.keys(activity).map(type => {
    const raw=mapNotificationRow({id:type,type,destination,subject:"Campus Cup",read_at:type==="registered"?"today":null});
    assert.ok(raw);
    const item=describeNotification(raw);
    assert.ok(item.title && item.action && /^\/[a-z]/.test(item.href));
    return item;
  });
  assert.equal(filterActivity(rows,"Competitions","live cup")[0].href,"/opportunities/"+destination);
  assert.equal(filterActivity(rows,"Unread","registration complete").length,0);
  assert.equal(filterActivity(rows,"Teams","invitation")[0].href,"/teams/"+destination);
  assert.equal(filterActivity(rows,"Messages","message")[0].href,"/messages?room="+destination);
  assert.equal(filterActivity(rows,"Assessments","results")[0].href,"/assessment/"+destination);
  assert.equal(mapNotificationRow({type:"constructor"}),null);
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

test("event and opportunity bookmarks stay distinct even with the same id", () => {
  const device = toggleSavedId(["event:123"], "123");
  assert.deepEqual(unsyncedSavedIds([], device), ["123"]);
  assert.deepEqual(mergeSavedIds(device, ["123"]), ["event:123", "123"]);
  assert.deepEqual(toggleSavedId(device, "123"), ["event:123"]);
  assert.deepEqual(toggleSavedId(device, "event:123"), ["123"]);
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
  assert.ok(!circle.includes("getPublicStudentBadges"));
  assert.ok(profile.includes("getPublicStudentBadges"));
  assert.ok(profile.includes("EarnedBadgesSection"));
  assert.ok(admin.includes("getBadgeEarnedCounts"));
});

test("badge rules support multiple conditions with all/any modes", () => {
  const base = { description: "", imageUrl: null, createdAt: "2026-01-01", active: true, sortOrder: 0 };
  const stats: BadgeStats = {
    competitions: 1,
    connections: 1,
    internships_applied: 0,
    records: 0,
    skills: 3,
    experience: 0,
    achievements: 0,
    teams: 0,
    saved: 0,
  };
  const allBadge: BadgeRecord = {
    ...base,
    id: "all",
    name: "Well rounded",
    criteriaMetric: "competitions",
    criteriaThreshold: 1,
    criteriaRules: [
      { metric: "competitions", threshold: 1 },
      { metric: "skills", threshold: 3 },
      { metric: "experience", threshold: 1 },
    ],
    criteriaMode: "all",
  };
  const anyBadge: BadgeRecord = { ...allBadge, id: "any", name: "One of them", criteriaMode: "any" };

  const [allEvaluated] = evaluateBadges([allBadge], stats);
  assert.equal(allEvaluated.earned, false, "all-mode needs every condition");
  assert.equal(allEvaluated.rules.filter((rule) => rule.earned).length, 2);
  assert.equal(allEvaluated.current, 2);
  assert.equal(allEvaluated.target, 3);

  const [anyEvaluated] = evaluateBadges([anyBadge], stats);
  assert.equal(anyEvaluated.earned, true, "any-mode is earned once one condition is met");

  assert.equal(validateBadgeDraft({ name: "Ok", description: "", criteriaRules: allBadge.criteriaRules, criteriaMode: "all" }), null);
  assert.match(
    validateBadgeDraft({ name: "Ok", description: "", criteriaRules: allBadge.criteriaRules, criteriaMode: "sometimes" }) ?? "",
    /all or any/
  );
  assert.match(
    validateBadgeDraft({ name: "Ok", description: "", criteriaRules: [{ metric: "skills", threshold: 0 }], criteriaMode: "all" }) ?? "",
    /whole number/
  );
  assert.equal(badgeRulesText(allBadge).includes(" and "), true);
  assert.equal(badgeRulesText(anyBadge).includes(" or "), true);
  assert.equal(evaluateBadges([allBadge], { ...stats, experience: 1 })[0].earned, true);
});

test("dashboard level follows profile-strength steps", () => {
  const step = (key: "fields" | "headline" | "photo" | "entry" | "record", done: boolean) => ({
    key,
    label: `Step ${key}`,
    done,
    hint: "",
    action: "edit" as const,
  });
  const pro = levelInfo([
    step("fields", true),
    step("headline", true),
    step("photo", true),
    step("entry", true),
    step("record", false),
  ]);
  assert.equal(pro.percent, 80);
  assert.equal(pro.title, "Pro");
  assert.equal(pro.nextTitle, "Legend");
  assert.equal(pro.stepsLeft, 1);
  assert.equal(pro.nextStepLabel, "Step record");

  const rising = levelInfo([
    step("fields", true),
    step("headline", true),
    step("photo", true),
    step("entry", false),
    step("record", false),
  ]);
  assert.equal(rising.percent, 60);
  assert.equal(rising.level, 2);
  assert.equal(rising.title, "Rising");
  assert.equal(rising.nextTitle, "Pro");

  const rookie = levelInfo([step("fields", true), step("headline", false), step("photo", false), step("entry", false), step("record", false)]);
  assert.equal(rookie.title, "Rookie");
  assert.equal(rookie.level, 1);

  const top = levelInfo([step("fields", true), step("headline", true), step("photo", true), step("entry", true), step("record", true)]);
  assert.equal(top.title, "Legend");
  assert.equal(top.stepsLeft, 0);
  assert.equal(top.nextTitle, null);
});

test("quests derive from unearned badges and incomplete steps, deduped and capped", () => {
  const base = { description: "", imageUrl: null, createdAt: "2026-01-01", active: true, sortOrder: 0 };
  const badges: BadgeRecord[] = [
    { ...base, id: "arena", name: "In the Arena", criteriaMetric: "competitions", criteriaThreshold: 3, sortOrder: 1 },
    { ...base, id: "skill", name: "Skill Stack", criteriaMetric: "skills", criteriaThreshold: 2, sortOrder: 2 },
    { ...base, id: "conn", name: "Connector", criteriaMetric: "connections", criteriaThreshold: 5, sortOrder: 3 },
    { ...base, id: "done", name: "First Shot", criteriaMetric: "records", criteriaThreshold: 1, sortOrder: 4 },
  ];
  const stats: BadgeStats = {
    competitions: 1,
    connections: 0,
    internships_applied: 0,
    records: 1,
    skills: 1,
    experience: 0,
    achievements: 0,
    teams: 0,
    saved: 0,
  };
  const evaluated = evaluateBadges(badges, stats);
  const emptySteps = buildDashboardSteps({
    profile: null,
    missingFields: ["fullName"],
    hasPhoto: false,
    entryCount: 0,
    recordsCount: 0,
  });
  const deduped = buildQuests({ badges: evaluated, steps: emptySteps });
  assert.equal(deduped.active.length, 3, "capped at three quests");
  assert.ok(deduped.moreCount > 0);
  assert.equal(
    deduped.active.filter((quest) => quest.title === "Enter a competition").length,
    0,
    "the competition step is skipped when an unearned competition badge quest exists"
  );

  const doneSteps = buildDashboardSteps({
    profile: { headline: "Data analyst" } as never,
    missingFields: [],
    hasPhoto: true,
    entryCount: 1,
    recordsCount: 1,
  });
  const quests = buildQuests({ badges: evaluated, steps: doneSteps });
  const arena = quests.active.find((quest) => quest.id === "badge:arena");
  assert.ok(arena);
  assert.equal(arena?.reward, "Unlocks the In the Arena badge");
  assert.equal(arena?.current, 1);
  assert.equal(arena?.target, 3);
  assert.equal(arena?.cta, "Browse");
  assert.equal(quests.moreCount, 0);
  assert.equal(quests.completedCount, 6, "one earned badge plus five done steps");
});

test("weekly streak counts consecutive IST days from real activity timestamps", () => {
  // Wednesday 23 Dec 2026, 10:00 IST
  const now = new Date("2026-12-23T10:00:00+05:30");
  const streak = computeWeekStreak(
    ["2026-12-23T09:00:00+05:30", "2026-12-22T23:30:00+05:30", "2026-12-21T08:00:00+05:30", "2026-12-18T12:00:00+05:30"],
    now
  );
  assert.equal(streak.streak, 3);
  assert.equal(streak.hasActivity, true);
  assert.equal(streak.days.length, 7);
  assert.equal(streak.days[0].label, "M");
  assert.equal(streak.days[0].active, true);
  assert.equal(streak.days[1].active, true);
  assert.equal(streak.days[2].state, "today");
  assert.equal(streak.days[2].active, true);
  assert.equal(streak.days[5].state, "upcoming");

  const quiet = computeWeekStreak([], now);
  assert.equal(quiet.streak, 0);
  assert.equal(quiet.hasActivity, false);

  const lateNight = computeWeekStreak(["2026-12-22T18:45:00Z"], now); // 00:15 IST on the 23rd
  assert.equal(lateNight.days[2].active, true, "UTC evening belongs to the next IST day");
});

test("new badge banner ignores the first visit and reports earned since the baseline", () => {
  const base = { description: "", imageUrl: null, createdAt: "2026-01-01", active: true, sortOrder: 0 };
  const badges: BadgeRecord[] = [
    { ...base, id: "a", name: "First Shot", criteriaMetric: "records", criteriaThreshold: 1 },
    { ...base, id: "b", name: "Connector", criteriaMetric: "connections", criteriaThreshold: 1 },
  ];
  const stats: BadgeStats = {
    competitions: 0,
    connections: 1,
    internships_applied: 0,
    records: 1,
    skills: 0,
    experience: 0,
    achievements: 0,
    teams: 0,
    saved: 0,
  };
  const evaluated = evaluateBadges(badges, stats);
  assert.deepEqual(newlyEarnedBadges(evaluated, null).map((badge) => badge.id), []);
  assert.deepEqual(newlyEarnedBadges(evaluated, ["a"]).map((badge) => badge.id), ["b"]);
  assert.deepEqual(newlyEarnedBadges(evaluated, ["a", "b"]), []);
  assert.equal(parseSeenBadgeIds(null), null);
  assert.deepEqual(parseSeenBadgeIds('["a","bad",3]'), ["a", "bad"]);
  assert.equal(parseSeenBadgeIds("not json"), null);
});

test("flexible badge criteria are wired through migration, admin builder and dashboard", () => {
  const migration = readFileSync(new URL("../supabase/migrations/026_badge_criteria_rules.sql", import.meta.url), "utf8");
  const admin = readFileSync(new URL("../src/components/admin/BadgeManager.tsx", import.meta.url), "utf8");
  const panel = readFileSync(new URL("../src/components/dashboard/BadgesPanel.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const rewards = readFileSync(new URL("../src/lib/dashboardRewards.ts", import.meta.url), "utf8");

  assert.ok(migration.includes("add column if not exists criteria_rules jsonb"));
  assert.ok(migration.includes("add column if not exists criteria_mode text"));
  assert.ok(migration.includes("badges_criteria_mode_check"));
  assert.ok(migration.includes("pr.is_public = true"));
  assert.ok(migration.includes("if not public.is_admin() then"));
  assert.ok(!/grant execute on function public\.get_badge_earned_counts\(\) to anon/.test(migration));
  for (const metric of [
    "competitions",
    "connections",
    "internships_applied",
    "records",
    "skills",
    "experience",
    "achievements",
    "teams",
    "saved",
  ]) {
    assert.ok(migration.includes(`when '${metric}'`), `migration must evaluate ${metric}`);
  }

  assert.ok(admin.includes("Add condition"));
  assert.ok(admin.includes("Meet any one"));
  assert.ok(admin.includes("badgeRulesText"));
  assert.ok(panel.includes("badgeRulesText"));
  assert.ok(panel.includes("dash-ring-badge"));
  assert.ok(page.includes("dashboardRewards"));
  assert.ok(page.includes("New badge unlocked"));
  assert.ok(rewards.includes("computeWeekStreak"));
});

test("dashboard v2 has profile editor, quests, accordions and empty/error states", () => {
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const skills = readFileSync(new URL("../src/components/dashboard/SkillsCard.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");
  assert.ok(page.includes("<ProfileEditor"));
  assert.ok(page.includes("Edit profile"));
  assert.ok(page.includes("Public profile"));
  assert.ok(page.includes("Your quests"));
  assert.ok(page.includes("Competitions &amp; rounds"));
  assert.ok(page.includes("Requests &amp; connections"));
  assert.ok(page.includes("This week"));
  assert.ok(page.includes("Internships applied"));
  assert.ok(page.includes("dash-card dv-card dv-card--saved") || page.includes("dv-card--saved"));
  assert.ok(skills.includes("Skills"));
  assert.ok(skills.includes("Achievements & certifications"));
  assert.ok(skills.includes("createStudentSkill"));
  assert.ok(skills.includes("updateStudentRecord"));
  assert.ok(css.includes(".dash-story"));
  assert.ok(css.includes("conic-gradient"));
  assert.ok(css.includes("@media (max-width: 760px)"));
  assert.ok(css.includes("prefers-reduced-motion"));
});

test("badges panel does not share the profile-strength ring layout classes", () => {
  const panel = readFileSync(new URL("../src/components/dashboard/BadgesPanel.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");
  const section = panel.match(/<section className="([^"]+)"/)?.[1] ?? "";
  assert.ok(section.split(/\s+/).includes("dash-badges"), "badges panel section must use dash-badges");
  assert.ok(!section.split(/\s+/).includes("dash-ring"), "badges panel must not reuse the profile ring root class");
  assert.ok(!/dash-ring__(count|all|strip|detail|criteria|progress|all-list)/.test(panel + css));
  for (const name of ["count", "all", "strip", "detail", "detail-top", "criteria", "progress", "all-list"]) {
    assert.ok(panel.includes(`dash-badges__${name}`), `panel uses dash-badges__${name}`);
    assert.ok(css.includes(`.dash-badges__${name}`), `css styles .dash-badges__${name}`);
  }
});

test("badges expand into a full-size popover with popper and phone alignment pass", () => {
  const panel = readFileSync(new URL("../src/components/dashboard/BadgesPanel.tsx", import.meta.url), "utf8");
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");

  assert.ok(panel.includes("BadgePopper"));
  assert.ok(panel.includes('role="dialog"'));
  assert.ok(panel.includes('aria-modal="true"'));
  assert.ok(panel.includes("badge-pop__medal"));
  assert.ok(panel.includes("badge-pop__rules"));
  assert.ok(panel.includes("badge-pop__desc"));
  assert.ok(panel.includes("badge-pop__close"));
  assert.ok(panel.includes("newBadgeIds.includes"));
  assert.ok(panel.includes("onOpenBadgeChange"));
  assert.ok(page.includes("navigator.vibrate"));
  assert.ok(page.includes("BadgePopper"));
  assert.ok(page.includes("openBadgeId={openBadgeId}"));
  assert.ok(page.includes("onOpenBadgeChange={handleBadgeOpenChange}"));
  assert.ok(page.includes("newBadgeIds={newBadges"));
  assert.ok(css.includes(".badge-popper i"));
  assert.ok(css.includes("@keyframes badge-popper-flight"));
  assert.ok(css.includes("@keyframes badge-medal-pop"));
  assert.ok(css.includes(".badge-pop__card"));
  assert.ok(css.includes(".dash-ring-badge.is-new"));
  assert.ok(css.includes("border-radius: 24px 24px 0 0"), "badge popover becomes a bottom sheet on phones");
  assert.ok(css.includes("--reach"));
  const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
  assert.ok(reduced.includes(".badge-popper i"), "popper respects reduced motion");
  assert.ok(reduced.includes(".badge-pop__card"));
  const phone = css.slice(css.indexOf("Phone alignment pass"));
  assert.ok(phone.includes("padding: 0 12px"));
  assert.ok(phone.includes(".dash-profile__stats"));
  assert.ok(phone.includes(".dv-item:first-child"));
  assert.ok(phone.includes(".dash-card__head"));
});

test("profile editor progress rises live as details are filled", () => {
  const empty: DashboardFormState = {
    fullName: "",
    collegeId: "",
    course: "",
    yearOfStudy: "",
    gender: "",
    headline: "",
    instagramHandle: "",
    phone: "",
  };
  const start = profileFormProgress(empty, false);
  assert.equal(start.filled, 0);
  assert.equal(start.total, 9);
  assert.equal(start.percent, 0);
  assert.deepEqual(start.missing.slice(0, 2), ["Name", "College"]);

  assert.equal(profileFormProgress({ ...empty, fullName: "   " }, false).filled, 0);

  const partial = profileFormProgress(
    { ...empty, fullName: " Ananya ", collegeId: "college-1", course: "BSc Physics" },
    true
  );
  assert.equal(partial.filled, 4);
  assert.equal(partial.percent, 44);

  const full = profileFormProgress(
    {
      fullName: "Ananya",
      collegeId: "college-1",
      course: "BSc Physics",
      yearOfStudy: "2",
      gender: "Female",
      headline: "Physics and ML",
      instagramHandle: "ananya",
      phone: "+91 98765 43210",
    },
    true
  );
  assert.equal(full.percent, 100);
  assert.deepEqual(full.missing, []);
});

test("avatar crop covers the square and clamps pan at any zoom or rotation", () => {
  assert.equal(AVATAR_OUTPUT_SIZE, 512);
  const landscape = avatarCropLayout(1200, 800, 512, { zoom: 1, rotation: 0, offsetX: 0, offsetY: 0 });
  assert.equal(landscape.drawHeight, 512);
  assert.equal(landscape.drawWidth, 768);
  assert.equal(landscape.offsetX, 0);

  const panned = avatarCropLayout(1200, 800, 512, { zoom: 1, rotation: 0, offsetX: 9999, offsetY: -9999 });
  assert.equal(panned.offsetX, 128);
  assert.equal(panned.offsetY, 0);

  const portrait = avatarCropLayout(600, 900, 512, { zoom: 1, rotation: 0, offsetX: 0, offsetY: 0 });
  assert.equal(portrait.drawWidth, 512);
  assert.equal(portrait.drawHeight, 768);

  const rotated = avatarCropLayout(600, 900, 512, { zoom: 1, rotation: 90, offsetX: 0, offsetY: 0 });
  assert.equal(rotated.quarter, 1);
  assert.equal(rotated.drawWidth, 768);
  assert.equal(rotated.drawHeight, 512);

  const zoomed = avatarCropLayout(1200, 800, 512, { zoom: 10, rotation: 0, offsetX: 0, offsetY: 0 });
  assert.equal(zoomed.drawWidth, 768 * 3);
});

test("dashboard wires compact profile editor, live progress and avatar cropper", () => {
  const page = readFileSync(new URL("../src/pages/DashboardPage.tsx", import.meta.url), "utf8");
  const editor = readFileSync(new URL("../src/components/dashboard/ProfileEditor.tsx", import.meta.url), "utf8");
  const dialog = readFileSync(new URL("../src/components/dashboard/AvatarCropDialog.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");
  assert.ok(page.includes("AvatarCropDialog"));
  assert.ok(page.includes("photo={avatarSrc}"));
  assert.match(page, /className="account-photo"[\s\S]*?onClick=\{pickPhoto\}/);
  assert.match(page, /loading="eager" fetchPriority="high"/);
  assert.match(page, /role="switch" aria-checked=\{profile.isPublic\}/);
  assert.ok(page.includes('href="#applied"') && page.includes('id="applied"'));
  assert.ok(page.includes('href="#entries"') && page.includes('id="entries"'));
  assert.match(editor, /<progress[^>]+max=\{steps.length\}/);
  assert.ok(editor.includes("Other course"));
  assert.ok(editor.includes("<CollegeSearch"));
  assert.ok(editor.includes("normalizePhoneNumber(form.phone)"));
  assert.ok(dialog.includes("drawAvatarCrop"));
  assert.ok(dialog.includes("setPointerCapture"));
  for (const selector of [
    ".dash-field__icon",
    ".dash-editor-meter__bar",
    ".dash-story__edit",
    ".dash-crop__canvas",
    ".dash-profile__extra--photo",
  ]) {
    assert.ok(css.includes(selector), `css defines ${selector}`);
  }
});

test("phone dashboard keeps one title gutter, drops the card hint and settles badge motion", () => {
  const css = readFileSync(new URL("../src/dashboard.css", import.meta.url), "utf8");
  const phone = css.slice(css.indexOf("Phone alignment pass"));
  const titleAt = phone.indexOf(".dash-v2 > .dash__inner > .dash-v2__title");
  const titleRule = phone.slice(titleAt, phone.indexOf("}", titleAt));
  assert.ok(titleAt >= 0);
  assert.ok(!titleRule.includes("padding-inline"), "title shares the card gutter instead of doubling it");
  assert.ok(phone.includes(".dash-card__hint {\n    display: none;"), "public-profile hint is hidden on phones");
  const backdrop = css.slice(css.indexOf(".badge-pop-backdrop {"));
  const backdropRule = backdrop.slice(0, backdrop.indexOf("}"));
  assert.ok(!backdropRule.includes("backdrop-filter"), "badge backdrop avoids heavy blur on phones");
  const glow = css.slice(css.indexOf("badge-new-glow 1.9s"));
  assert.ok(!glow.slice(0, glow.indexOf(";")).includes("infinite"), "new-badge glow settles after the pop");
});

test("team invites show JAVLIN and accept both old and newly shared codes", () => {
  const stored = "DSH-BAK79";
  assert.equal(displayTeamCode(stored), "JAVLIN-BAK79");
  assert.equal(teamCodeForLookup(displayTeamCode(stored)), stored);
  assert.equal(teamCodeForLookup("  javlin-bak79  "), stored);
  assert.equal(teamCodeForLookup(stored), stored);
  assert.equal(displayTeamCode("CUSTOM"), "CUSTOM");
  assert.equal(teamCodeForLookup(" custom "), "CUSTOM");
});

test("Inbox only offers decisions for a real incoming pending connection", () => {
  const raw={id:"notice",type:"connection_request",user_id:"me",actor_user_id:"sender",connection_id:"pair"};
  const request={requester_user_id:"sender",recipient_user_id:"me",status:"pending"};
  function state(relation:unknown){
    const row=mapNotificationRow({...raw,student_connections:relation});
    assert.ok(row);
    return describeNotification(row).request;
  }
  assert.equal(state(request),"pending");
  assert.equal(state({...request,status:"accepted"}),"accepted");
  assert.equal(state({...request,recipient_user_id:"other"}),null);
  assert.equal(state({...request,requester_user_id:"other"}),null);
  assert.equal(state(null),null);
});

test("Homepage search finds student tasks, campus content and opportunity categories",()=>{
  for (const [keyword,url] of [["resume","/resumes"],["connections","/circle/connections"],
    ["saved","/dashboard"],["college videos","/college-videos"],["student ratings","/college-reviews"],
    ["Javlin internship platform","/opportunities/internships"],["competition platform","/opportunities/competitions"]]){
    assert.ok(matchingSections(keyword).some(link=>link.href===url),keyword);
  }
});

import {collegeJsonLd} from "../src/lib/jsonLd.ts";
import {collegeMeta} from "../src/lib/seo.ts";
test("College pages only declare real ratings and use canonical breadcrumbs",()=>{
  const c={slug:"sample",name:"Sample College",location:"New Delhi",campus:"North",courses:["Physics"],about:null};
  const page=collegeJsonLd(c,undefined,[]);
  assert.ok(!serializeJsonLd(page).includes("aggregateRating"));
  assert.equal(page.breadcrumb.itemListElement.at(-1)?.item,SITE_URL+"/explore/sample");
  const reviewed=collegeJsonLd(c,undefined,[4,5,0]).mainEntity.aggregateRating;
  assert.equal(reviewed?.ratingValue,4.5);
  assert.equal(reviewed?.ratingCount,2);
  assert.ok(collegeMeta(c,0).description.includes("Physics"));
  assert.ok(collegeMeta(c,1).title.includes("Reviews"));
});

import {courseCount, suggestCourses} from "../src/lib/courseSearch.ts";
test("Indian programme search ranks common abbreviations, full names and campus options", () => {
  assert.ok(courseCount > 900);
  assert.equal(suggestCourses("B Tech CSE")[0], "B.Tech Computer Science and Engineering");
  assert.equal(suggestCourses("B.Com honours")[0],"B.Com. (Hons.)");
  assert.equal(suggestCourses("BA eco")[0],"B.A. Economics");
  assert.equal(suggestCourses("bachelor of computer applications")[0],"BCA");
  assert.equal(suggestCourses("mbbs")[0],"MBBS");
  assert.deepEqual(suggestCourses("No course by this name"),[]);
  assert.equal(suggestCourses("",["Campus course"])[0],"Campus course");
  assert.equal(suggestCourses("BCom",["B.Com","B.COM."]).filter(label=>label.toLowerCase().replaceAll(".","")==="bcom").length,1);
});

test("each listed logo is a local WebP with an attributable source", () => {
  const sources = JSON.parse(readFileSync(new URL("../assets/college-logo-sources.json",import.meta.url),"utf8"));
  assert.ok(Object.keys(sources).length>=367);
  for (const slug of Object.keys(sources)) {
    assert.ok(["directory","official","parent"].includes(sources[slug].kind));
    assert.ok(sources[slug].source.startsWith("http"));
    const bytes=readFileSync(new URL("../public/college-logos/"+slug+".webp",import.meta.url));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
  }
});
