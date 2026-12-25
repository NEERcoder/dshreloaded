const OPPORTUNITY_CATEGORY_PARAMS = new Set([
  "internships",
  "certifications",
  "competitions",
  "research",
]);

export type ListCtaKind = "event" | "internship" | "certification" | "competition" | "research";

const KIND_BY_SEGMENT: Record<string, ListCtaKind> = {
  internships: "internship",
  internship: "internship",
  certifications: "certification",
  certification: "certification",
  competitions: "competition",
  competition: "competition",
  hackathons: "competition",
  hackathon: "competition",
  research: "research",
};

const CTA_LABELS: Record<ListCtaKind, string> = {
  event: "List your event",
  internship: "List your internship",
  certification: "List your certification",
  competition: "List your competition",
  research: "List your research",
};

export function listCtaKind(path: string): ListCtaKind {
  const clean = path.split(/[?#]/)[0].toLowerCase();
  for (const segment of clean.split("/").filter(Boolean)) {
    const kind = KIND_BY_SEGMENT[segment];
    if (kind) return kind;
  }
  return "event";
}

export function listCtaLabel(path: string): string {
  return CTA_LABELS[listCtaKind(path)];
}

const MOBILE_BAR_HIDDEN_ROOTS = [
  "/assessment",
  "/assessments",
  "/login",
  "/signin",
  "/signup",
  "/register",
  "/reset-password",
  "/forgot-password",
  "/onboarding",
  "/join",
  "/apply",
  "/resumes",
  "/admin",
];

/**
 * Phone bottom section bar visibility. Hidden on auth/onboarding, full-screen
 * flows (internship application form, resume editor), and opportunity detail
 * pages, which carry their own sticky apply bar.
 */
export function showMobileSectionBar(path: string): boolean {
  const clean = (path.split(/[?#]/)[0].replace(/\/+$/, "") || "/").toLowerCase();
  if (MOBILE_BAR_HIDDEN_ROOTS.some((root) => clean === root || clean.startsWith(root + "/"))) {
    return false;
  }
  if (clean.startsWith("/opportunities/")) {
    const param = clean.slice("/opportunities/".length).split("/")[0];
    if (!OPPORTUNITY_CATEGORY_PARAMS.has(param)) return false;
  }
  return true;
}
