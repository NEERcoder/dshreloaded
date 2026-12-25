/**
 * Saved listings storage helpers. The browser key remains the immediate source
 * of truth (works offline and signed out); when 024_saved_listings.sql is
 * applied, signed-in saves are merged with the account's rows.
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

/** Union of this device's saves and the account's saves, local order first. */
export function mergeSavedIds(local: readonly string[], remote: readonly string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const id of [...local, ...remote]) {
    if (typeof id !== "string" || id.length === 0 || seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged;
}

/** Only opportunities have remote rows. Event bookmarks stay on this device. */
export function unsyncedSavedIds(remote: readonly string[], local: readonly string[]): string[] {
  const onServer = new Set(remote);
  const seen = new Set<string>();
  const missing: string[] = [];
  for (const id of local) {
    if (typeof id !== "string" || id.length === 0 || id.startsWith("event:") || onServer.has(id) || seen.has(id)) continue;
    seen.add(id);
    missing.push(id);
  }
  return missing;
}
