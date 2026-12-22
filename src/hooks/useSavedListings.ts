import { useCallback, useEffect, useState } from "react";
import {
  SAVED_LISTINGS_STORAGE,
  parseSavedListings,
  toggleSavedId,
} from "../lib/savedListings";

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

  const toggle = useCallback((id: string) => {
    setIds((current) => {
      const next = toggleSavedId(current, id);
      writeStorage(next);
      window.dispatchEvent(new Event(SYNC_EVENT));
      return next;
    });
  }, []);

  const isSaved = useCallback((id: string) => ids.includes(id), [ids]);

  return { ids, isSaved, toggle };
}
