import { getOpenOpportunityCount, type OpportunityRecord } from "./dataAccess";
import { getPublishedEvents } from "./eventsAccess";
import { isNotHackathonListing } from "./opportunityKind";
import type { CountedSectionId, SectionCounts } from "./sectionHeading";

const CACHE_TTL_MS = 3 * 60 * 1000;
let cachedCounts: { expiresAt: number; counts: SectionCounts } | null = null;
let pendingCounts: Promise<SectionCounts> | null = null;

async function countOpportunities(
  category: OpportunityRecord["category"],
  section: CountedSectionId,
  belongs?: (item: OpportunityRecord) => boolean
): Promise<number | null> {
  const result = await getOpenOpportunityCount(category, belongs);
  if (result.error) {
    console.warn(`Could not load the ${section} count; showing its section name.`, result.error);
    return null;
  }
  return result.data;
}

async function countEvents(): Promise<number | null> {
  const result = await getPublishedEvents();
  if (result.status !== "ok") {
    console.warn("Could not load the events count; showing its section name.", result.error);
    return null;
  }
  return result.events.length;
}

export function getSectionCounts(): Promise<SectionCounts> {
  const now = Date.now();
  if (cachedCounts && cachedCounts.expiresAt > now) {
    return Promise.resolve(cachedCounts.counts);
  }
  if (pendingCounts) return pendingCounts;

  const request = Promise.all([
    countOpportunities("internship", "internships"),
    countOpportunities("certification", "certifications"),
    countOpportunities("competition", "competitions", isNotHackathonListing),
    countOpportunities("research", "research"),
    countEvents(),
  ]).then(([internships, certifications, competitions, research, events]) => {
    const counts: SectionCounts = {
      internships,
      certifications,
      competitions,
      research,
      events,
    };
    cachedCounts = { counts, expiresAt: Date.now() + CACHE_TTL_MS };
    return counts;
  }).finally(() => {
    pendingCounts = null;
  });

  pendingCounts = request;
  return request;
}
