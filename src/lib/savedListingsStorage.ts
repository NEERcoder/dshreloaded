import { mergeSavedIds, parseSavedListings, savedListingsKey } from "./savedListings.ts";

const syncEvent = "javlin:saved-listings";
const fallback = new Map<string, string>();
const guestKey = savedListingsKey(null);
export const importKey = (owner: string) => savedListingsKey(owner) + ".pending";

function storageFor(key: string) {
  return key === guestKey || key.endsWith(".pending") ? window.sessionStorage : window.localStorage;
}

// Return the raw string so React receives a stable snapshot between changes.
export function readSaves(key: string): string | null {
  if (fallback.has(key)) return fallback.get(key)!;
  try {
    return storageFor(key).getItem(key);
  } catch {
    return null;
  }
}

export function writeSaves(key: string, ids: string[]) {
  const raw = JSON.stringify(ids);
  try {
    const storage = storageFor(key);
    if (ids.length) storage.setItem(key, raw);
    else storage.removeItem(key);
    fallback.delete(key);
  } catch {
    fallback.set(key, raw);
  }
  window.dispatchEvent(new Event(syncEvent));
}

export function subscribeToSaves(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(syncEvent, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(syncEvent, update);
  };
}

// Only the first account signed in on this tab can accept this offer.
// Pending guest items are never part of an account's automatic sync.
export function offerGuestSaves(owner: string) {
  const guest = parseSavedListings(readSaves(guestKey));
  if (!guest.length) return;
  const key = importKey(owner);
  writeSaves(key, mergeSavedIds(parseSavedListings(readSaves(key)), guest));
  writeSaves(guestKey, []);
}
