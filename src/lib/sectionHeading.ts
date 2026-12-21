import type { SectionTabId } from "./sidebarNav";

export type CountedSectionId = Exclude<SectionTabId, "all" | "circle">;
export type SectionCounts = Record<CountedSectionId, number | null>;

export const SECTION_COUNT_MILESTONES = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000] as const;

const SECTION_COPY: Record<CountedSectionId, { fallback: string; singular: string; plural: string }> = {
  internships: {
    fallback: "Internships",
    singular: "open internship",
    plural: "open internships",
  },
  certifications: {
    fallback: "Certifications",
    singular: "certification",
    plural: "certifications",
  },
  competitions: {
    fallback: "Competitions",
    singular: "competition",
    plural: "competitions",
  },
  research: {
    fallback: "Research",
    singular: "open research opportunity",
    plural: "open research opportunities",
  },
  events: {
    fallback: "Events",
    singular: "event",
    plural: "events",
  },
};

export function formatSectionHeading(
  section: SectionTabId,
  count?: number | null
): string {
  if (section === "all") return "Home";
  if (section === "circle") return "Connect with like-minded people";

  const copy = SECTION_COPY[section];
  if (count === null || count === undefined || !Number.isFinite(count)) return copy.fallback;

  const exactCount = Math.floor(count);
  if (exactCount < 1) return copy.fallback;

  const label = exactCount < SECTION_COUNT_MILESTONES[0]
    ? String(exactCount)
    : `${SECTION_COUNT_MILESTONES.reduce(
        (milestone, threshold) => exactCount >= threshold ? threshold : milestone,
        SECTION_COUNT_MILESTONES[0]
      )}+`;

  return `${label} ${exactCount === 1 ? copy.singular : copy.plural}`;
}

export type SectionHeadingParts = {
  before: string;
  accent: string | null;
  after: string;
};

/**
 * The same heading split around the emphasised part: the count on listing
 * pages and "like-minded" on Circle. The plain text of the three parts always
 * equals `formatSectionHeading`.
 */
export function sectionHeadingParts(
  section: SectionTabId,
  count?: number | null
): SectionHeadingParts {
  const text = formatSectionHeading(section, count);
  if (section === "circle") {
    const before = "Connect with ";
    const accent = "like-minded";
    return { before, accent, after: text.slice(before.length + accent.length) };
  }
  if (section === "all") return { before: text, accent: null, after: "" };
  const match = /^(\d+\+?)\s+(.*)$/.exec(text);
  if (!match) return { before: text, accent: null, after: "" };
  return { before: "", accent: match[1], after: ` ${match[2]}` };
}
