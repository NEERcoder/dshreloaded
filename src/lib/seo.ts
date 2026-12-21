import { canonicalizePath } from "./javlinRoute.ts";

export const SITE_NAME = "JAVLIN";
export const SITE_URL = "https://dusciencehub.in";
export const THEME_COLOR = "#071A33";
export const DEFAULT_TITLE = "JAVLIN — Shoot Your Shot.";
export const DEFAULT_DESCRIPTION =
  "Opportunities, competitions, teams, learning and your college journey — all in one place.";
export const SITE_LOGO_PATH = "/brand/javlin-logo.png";

export type PageMeta = {
  title: string;
  description: string;
};

export const PAGE_META: Record<string, PageMeta> = {
  "/opportunities/internships": {
    title: "Internships for Students in India | JAVLIN",
    description: "Browse open internships for students across India — role, organisation, stipend, duration and deadline.",
  },
  "/opportunities/certifications": {
    title: "Certifications for Students | JAVLIN",
    description: "Find certification programmes for students, filtered by field, duration, mode and provider.",
  },
  "/opportunities/competitions": {
    title: "Competitions for Students | JAVLIN",
    description: "Discover competitions open to students — organiser, eligibility, prize and registration deadline.",
  },
  "/opportunities/research": {
    title: "Research Opportunities for Students | JAVLIN",
    description: "Browse research assistantships, lab projects and fellowships open to students, by area and institution.",
  },
  "/circle": {
    title: "Circle — Student Directory | JAVLIN",
    description: "Discover students, shared interests and people building something alongside you.",
  },
};

/** Canonical path used for routing, canonical URLs and sitemap entries. */
export function normalizePath(path: string): string {
  if (!path) return "/";
  const withoutQuery = path.split(/[?#]/, 1)[0] || "/";
  const canonical = canonicalizePath(withoutQuery);
  return canonical.length > 1 ? canonical.replace(/\/+$/, "") : "/";
}

export function pageMetaForPath(path: string): PageMeta | null {
  return PAGE_META[normalizePath(path)] ?? null;
}

export function canonicalUrl(path: string, origin = SITE_URL): string {
  const normalized = normalizePath(path);
  return `${origin.replace(/\/+$/, "")}${normalized}`;
}

export function absoluteAssetUrl(assetPath: string, origin = SITE_URL): string {
  return `${origin.replace(/\/+$/, "")}/${assetPath.replace(/^\/+/, "")}`;
}
