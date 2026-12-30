import type { FeatureIconName } from "../components/FeatureIcon";

/**
 * Single source of truth for the homepage rail and the mobile drawer, so the
 * two never drift. Destinations reuse only routes that already exist in
 * App.tsx. `feature` names supplied artwork that the rail and drawer render
 * instead of the stroke glyph in `icon`, which stays as the fallback.
 *
 * The Certifications item links to the existing filtered opportunity view at
 * `/opportunities/certifications`. The separate personal "My Certificates"
 * feature is still a future project and remains disabled where it appears.
 */
export type SidebarNavItem = {
  label: string;
  href?: string;
  icon: string;
  /** Icon from the JAVLIN pack (src/components/ui/Icon.tsx); outline idle, filled active. */
  pack?: import("../components/ui/Icon").IconName;
  /** Supplied full-colour artwork; wins over `icon` when present. */
  feature?: FeatureIconName;
  disabled?: boolean;
  /** Match the exact path (for "/") instead of the whole subtree. */
  exact?: boolean;
};

export const SIDEBAR_NAV: SidebarNavItem[] = [
  { label: "Home", href: "/", icon: "home", exact: true },
  { label: "Internships", href: "/opportunities/internships", icon: "briefcase", pack: "internships", feature: "internship" },
  { label: "Certifications", href: "/opportunities/certifications", icon: "award", pack: "certifications", feature: "certification" },
  { label: "Competitions", href: "/opportunities/competitions", icon: "trophy", pack: "competitions", feature: "competition" },
  { label: "Research", href: "/opportunities/research", icon: "flask", pack: "research" },
  { label: "Circle", href: "/circle", icon: "users", pack: "circle" },
  { label: "Pulse", href: "/pulse", icon: "newspaper", pack: "pulse" },
];

/** Anchored at the bottom of the rail, below the Pulse News panel. */
export const SIDEBAR_DASHBOARD: SidebarNavItem = {
  label: "Dashboard",
  href: "/dashboard",
  icon: "grid",
  pack: "dashboard",
  feature: "dashboard",
};

/** The seven primary browse destinations shown in the persistent section row. */
export type SectionTabId =
  | "all"
  | "internships"
  | "certifications"
  | "competitions"
  | "research"
  | "events"
  | "circle";

export type SectionTabItem = {
  id: SectionTabId;
  label: string;
  href: string;
  icon: string;
  /** JAVLIN pack icon; "all" keeps its existing grid glyph. */
  pack?: import("../components/ui/Icon").IconName;
};

export const SECTION_TABS: SectionTabItem[] = [
  { id: "all", label: "All", href: "/", icon: "grid" },
  { id: "internships", label: "Internships", href: "/opportunities/internships", icon: "briefcase", pack: "internships" },
  { id: "certifications", label: "Certifications", href: "/opportunities/certifications", icon: "award", pack: "certifications" },
  { id: "competitions", label: "Competitions", href: "/opportunities/competitions", icon: "trophy", pack: "competitions" },
  { id: "research", label: "Research", href: "/opportunities/research", icon: "flask", pack: "research" },
  { id: "events", label: "Events", href: "/events", icon: "calendar", pack: "events" },
  { id: "circle", label: "Circle", href: "/circle", icon: "users", pack: "circle" },
];

/** The tab that owns this path, or null when the path is not a section page. */
export function activeSectionTab(path: string): SectionTabItem | null {
  return SECTION_TABS.find((tab) => tab.href === path) ?? null;
}

/** True only on the seven primary pages, never on a detail or nested route. */
export function isSectionTabPath(path: string): boolean {
  return activeSectionTab(path) !== null;
}

/**
 * The section pages that retain the navy canvas, including legacy section
 * routes that are intentionally not part of the seven-tab navigation.
 */
const SECTION_CANVAS_ROOTS = new Set([
  "/opportunities/internships",
  "/opportunities/certifications",
  "/opportunities/competitions",
  "/opportunities/research",
  "/events",
  "/hackathons",
  "/circle",
]);

export function isSectionCanvasRoot(path: string): boolean {
  return SECTION_CANVAS_ROOTS.has(path);
}

/**
 * Opportunity/event feeds keep their locked scrolling behavior. Circle remains
 * a long page, while Pulse uses regular document scrolling.
 */
const FEED_SCROLL_ROOTS = new Set(
  [...SECTION_CANVAS_ROOTS].filter((path) => path !== "/circle")
);

export function selectedEventId(search: string): string | null {
  return new URLSearchParams(search.split("#", 1)[0]).get("event")?.trim() || null;
}

export function isFeedScrollRoot(path: string, search = ""): boolean {
  return FEED_SCROLL_ROOTS.has(path) && !(path === "/events" && selectedEventId(search));
}

/**
 * The exact routes the desktop rail can render inside its shell. Hackathons
 * remains a legacy shell destination even though it is no longer a primary tab.
 */
export const SECTION_PATHS: string[] = [
  ...new Set([
    ...SIDEBAR_NAV.flatMap((item) => (item.href ? [item.href] : [])),
    SIDEBAR_DASHBOARD.href as string,
    ...SECTION_TABS.map((tab) => tab.href),
    "/hackathons",
  ]),
];


/**
 * True for the exact route only, so deeper paths (`/circle/<id>`, an
 * opportunity detail, `/teams/<id>`) keep their own standalone layout and
 * profile/detail links behave exactly as they did before. A query string is not
 * part of `path` in this router, so `/pulse?post=<id>` still resolves here.
 */
export function isSectionPath(path: string): boolean {
  return SECTION_PATHS.includes(path);
}
