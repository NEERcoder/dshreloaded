// The v1 key mixed guest and signed-in saves. Its owner cannot be inferred,
// so leave it untouched and restore account saves from the server instead.
export function savedListingsKey(userId: string | null): string {
  return userId ? `javlin.savedListings.v2.user.${userId}` : "javlin.savedListings.v2.guest";
}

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

// Bound PostgREST URL length and keep arbitrary local storage out of filters.
export function savedBatches(ids: readonly string[]): string[][] {
  const unique = [...new Set(ids.filter(id => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)))];
  const batches: string[][] = [];
  for (let i = 0; i < unique.length; i += 50) batches.push(unique.slice(i, i + 50));
  return batches;
}
