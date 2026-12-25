import { cue } from "../lib/feedback";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import {
  SAVED_LISTINGS_STORAGE,
  mergeSavedIds,
  parseSavedListings,
  toggleSavedId,
  unsyncedSavedIds,
} from "../lib/savedListings";
import { addSavedListingIds, getSavedListingIds, removeSavedListing } from "../lib/savedListingsAccess";

function readStorage(): string[] {
  try {
    return parseSavedListings(window.localStorage.getItem(SAVED_LISTINGS_STORAGE));
  } catch {
    return [];
  }
}

function writeStorage(ids: string[]) {
  try {
    window.localStorage.setItem(SAVED_LISTINGS_STORAGE, JSON.stringify(ids));
  } catch {
    // Storage can be unavailable (private mode, quota); the toggle still works
    // for this visit and nothing throws.
  }
}

const SYNC_EVENT = "javlin:saved-listings";

export function useSavedListings() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const changed = useRef(new Set<string>());
  const [ids, setIds] = useState<string[]>(() => readStorage());

  useEffect(() => {
    const sync = () => setIds(readStorage());
    window.addEventListener("storage", sync);
    window.addEventListener(SYNC_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(SYNC_EVENT, sync);
    };
  }, []);

  // Signed-in: pull the account's saves, merge with this device's, then push
  // whatever this device had locally. Missing table or offline leaves local
  // saves untouched (the access module reports `unavailable`, never throws).
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    changed.current.clear();
    void (async () => {
      const remote = await getSavedListingIds();
      if (!alive || remote.status !== "ok") return;
      const merged = mergeSavedIds(readStorage(), remote.ids.filter(id => !changed.current.has(id)));
      writeStorage(merged);
      setIds(merged);
      window.dispatchEvent(new Event(SYNC_EVENT));
      const missing = unsyncedSavedIds(remote.ids, merged).filter(id => !changed.current.has(id));
      if (missing.length > 0) await addSavedListingIds(missing);
    })();
    return () => {
      alive = false;
    };
  }, [userId]);

  const toggle = useCallback(
    (id: string) => {
      changed.current.add(id);
      const saving = !ids.includes(id);
      cue(saving ? "save" : "undo");
      const next = toggleSavedId(ids, id);
      writeStorage(next);
      setIds(next);
      window.dispatchEvent(new Event(SYNC_EVENT));
      if (userId && !id.startsWith("event:")) {
        if (saving) void addSavedListingIds([id]);
        else void removeSavedListing(id);
      }
    },
    [ids, userId]
  );

  const isSaved = useCallback((id: string) => ids.includes(id), [ids]);

  return { ids, isSaved, toggle };
}
