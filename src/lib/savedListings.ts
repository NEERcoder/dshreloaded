/**
 * Saved listings live in this browser only: there is no saved-listings table in
 * the schema. Pure read/parse/toggle helpers are kept here so the toggle logic
 * can be unit-tested without a DOM.
 */
export const SAVED_LISTINGS_STORAGE = "javlin.savedListings.v1";

export function parseSavedListings(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === "string" && entry.length > 0);
  } catch {
    return [];
  }
}

export function toggleSavedId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id];
}
