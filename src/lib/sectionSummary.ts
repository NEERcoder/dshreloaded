import { getOpenOpportunityCount, type OpportunityRecord } from "./dataAccess";
import { getPublishedEvents } from "./eventsAccess";
import type { CountedSectionId } from "./sectionHeading";

const CACHE_TTL_MS = 3 * 60 * 1000;
const counts = new Map<CountedSectionId, { expiresAt: number; value: number }>();
const pending = new Map<CountedSectionId, Promise<number | null>>();
const categories = {
  internships: "internship",
  certifications: "certification",
  competitions: "competition",
  research: "research",
} as const satisfies Record<Exclude<CountedSectionId, "events">, OpportunityRecord["category"]>;

async function readCount(section: CountedSectionId): Promise<number | null> {
  if (section === "events") {
    const feed = await getPublishedEvents();
    return feed.status === "ok" ? feed.events.length : null;
  }
  const result = await getOpenOpportunityCount(categories[section]);
  return result.error ? null : result.data;
}

// Only the active section heading displays a count. Never fetch the other
// categories speculatively or hold on to a failed read.
export function getSectionCount(section: CountedSectionId): Promise<number | null> {
  const cached = counts.get(section);
  if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value);
  const existing = pending.get(section);
  if (existing) return existing;
  const request = readCount(section).then(value => {
    if (value !== null) counts.set(section, {value, expiresAt: Date.now() + CACHE_TTL_MS});
    return value;
  }).finally(() => pending.delete(section));
  pending.set(section, request);
  return request;
}
