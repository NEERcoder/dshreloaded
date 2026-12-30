import { cue } from "../lib/feedback";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useAuth } from "../context/AuthContext";
import {
  savedListingsKey,
  mergeSavedIds,
  parseSavedListings,
  toggleSavedId,
  unsyncedSavedIds,
} from "../lib/savedListings";
import { importKey, readSaves, subscribeToSaves, writeSaves } from "../lib/savedListingsStorage";
import { addSavedListingIds, getSavedListingIds, removeSavedListing } from "../lib/savedListingsAccess";

function useIds(key: string | null) {
  const raw = useSyncExternalStore(subscribeToSaves, () => key ? readSaves(key) : null);
  return useMemo(() => parseSavedListings(raw), [raw]);
}

export function useSavedListings() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const key = savedListingsKey(userId);
  const ids = useIds(key);
  const pending = useIds(userId ? importKey(userId) : null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const initial = parseSavedListings(readSaves(key));
    void (async () => {
      const remote = await getSavedListingIds(userId);
      if (!alive || remote.status !== "ok") return;
      const local = parseSavedListings(readSaves(key));
      // Do not resurrect items removed while the request was in flight.
      const removed = new Set(initial.filter(id => !local.includes(id)));
      const merged = mergeSavedIds(local, remote.ids.filter(id => !removed.has(id)));
      writeSaves(key, merged);
      const missing = unsyncedSavedIds(remote.ids, initial).filter(id => !removed.has(id));
      if (missing.length) await addSavedListingIds(userId, missing);
    })();
    return () => {
      alive = false;
    };
  }, [key, userId]);

  const toggle = useCallback((id: string) => {
    const current = parseSavedListings(readSaves(key));
    const saving = !current.includes(id);
    cue(saving ? "save" : "undo");
    writeSaves(key, toggleSavedId(current, id));
    if (userId && !id.startsWith("event:")) {
      if (saving) void addSavedListingIds(userId, [id]);
      else void removeSavedListing(userId, id);
    }
  }, [key, userId]);

  function resolveGuestSaves(accept: boolean) {
    if (!userId) return;
    const offer = importKey(userId);
    const guest = parseSavedListings(readSaves(offer));
    if (accept && guest.length) {
      const current = parseSavedListings(readSaves(key));
      writeSaves(key, mergeSavedIds(current, guest));
      const added = unsyncedSavedIds(current, guest);
      if (added.length) void addSavedListingIds(userId, added);
    }
    writeSaves(offer, []);
  }

  const isSaved = useCallback((id: string) => ids.includes(id), [ids]);
  return { ids, isSaved, toggle, hasGuestSaves: pending.length > 0, resolveGuestSaves };
}
