import data from "../data/campusPhotos.json";
import { sanitizeExternalUrl } from "./urlSafety";
import type { CollegeRecord } from "../data/colleges";

type Archive = { initial?: string; photos: string[][] };
const archive: Record<string, Archive> = data;

export type CampusPhoto = { full: string; small: string; credit: string };

// A replacement cover always wins. Removing an upload also removes its cached
// WebP from the live gallery. The independently sourced photos remain available.
export function campusPhotos(college: Pick<CollegeRecord,"slug"|"heroImageUrl">): CampusPhoto[] {
  const entry = archive[college.slug];
  const current = sanitizeExternalUrl(college.heroImageUrl);
  const result: CampusPhoto[] = [];
  if (current && current !== entry?.initial) {
    result.push({full:current, small:current, credit:""});
  }
  for (const [id,credit] of entry?.photos ?? []) {
    if (!credit && (!current || current !== entry.initial)) continue;
    const full = "/campuses/" + id + ".webp";
    const small = !result.length ? "/campuses/" + id + "-sm.webp" : full;
    result.push({full,small,credit});
  }
  if (current && current === entry?.initial && !entry.photos.some(([,source]) => !source)) {
    result.push({full:current, small:current, credit:""});
  }
  return result;
}
