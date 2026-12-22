import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * One search field for the seven section pages. On phones the field lives in
 * the shared section bar (SectionTabs) instead of inside every page, so it
 * stays in the same place under the section heading while its meaning follows
 * the active section: the page mounts, registers its placeholder and reads the
 * term; on desktop the page keeps its own field bound to the same state.
 */

type SectionSearchConfig = { placeholder: string };

type SectionSearchValue = {
  term: string;
  setTerm: (next: string) => void;
  placeholder: string | null;
  configure: (config: SectionSearchConfig | null) => void;
};

const SectionSearchContext = createContext<SectionSearchValue | null>(null);

export function SectionSearchProvider({ path, children }: { path: string; children: ReactNode }) {
  const [term, setTerm] = useState("");
  const [config, setConfig] = useState<SectionSearchConfig | null>(null);
  const configure = useCallback((next: SectionSearchConfig | null) => {
    setConfig((prev) => {
      if (prev === next) return prev;
      if (prev && next && prev.placeholder === next.placeholder) return prev;
      return next;
    });
  }, []);

  // Leaving a section clears its query, so the next section opens unfiltered.
  // The placeholder is not cleared here: the next page registers its own on
  // mount, and a child's effect runs before this one on initial load, so
  // clearing it here would wipe the first section's placeholder.
  useEffect(() => {
    setTerm("");
  }, [path]);

  const value = useMemo<SectionSearchValue>(
    () => ({ term, setTerm, placeholder: config?.placeholder ?? null, configure }),
    [term, config, configure],
  );

  return (
    <SectionSearchContext.Provider value={value}>
      {children}
    </SectionSearchContext.Provider>
  );
}

export function useSectionSearchContext(): SectionSearchValue | null {
  return useContext(SectionSearchContext);
}

/**
 * A section page calls this with the placeholder its search should carry. The
 * returned term is the live query wherever it is typed — the shared mobile bar
 * or the page's own desktop field.
 */
export function useSectionSearch(placeholder: string): [string, (next: string) => void] {
  const context = useContext(SectionSearchContext);
  const { term, setTerm, configure } = context ?? {
    term: "",
    setTerm: () => {},
    configure: () => {},
  };

  useEffect(() => {
    if (!context) return;
    // Register only; no unregister on cleanup. The effect re-runs whenever the
    // context value changes (e.g. after typing), and a teardown to null here
    // would flip the shared bar's field off and re-on forever.
    configure({ placeholder });
  }, [context, configure, placeholder]);

  return [term, setTerm];
}
