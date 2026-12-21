import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../Icon";
import {
  getOpportunities,
  opportunitiesStreamAvailable,
  type OpportunityRecord,
} from "../../../lib/dataAccess";
import {
  activeFilterChips,
  applyOpportunityFilters,
  deriveFilterOptions,
  filtersWithoutChip,
  isDefaultFilters,
  toggleFacetValue,
  type ActiveFilterChip,
  type FilterOffering,
  type FilterOptions,
} from "../../../lib/opportunityFilters";
import { useOpportunityFilters } from "../../../hooks/useOpportunityFilters";
import { useSavedListings } from "../../../hooks/useSavedListings";
import { ORGANIZER_FORM_URL, EXTERNAL_LINK_PROPS } from "../../../lib/organizerCta";
import { formatListingCount } from "../../../lib/javlinListing";
import {
  JavlinCertificationCard,
  JavlinCompetitionCard,
  JavlinHostRow,
  JavlinInternshipCard,
  JavlinListCard,
  JavlinResearchCard,
} from "./JavlinCards";
import {
  JavlinCertificationFiltersRail,
  JavlinLocationRail,
} from "./JavlinRails";

export type JavlinLayout = "internship" | "research" | "certification" | "competition";

export type JavlinPostingCta = {
  label: string;
  above?: string;
  below?: string;
};

type Props = {
  categories: OpportunityRecord["category"][];
  layout: JavlinLayout;
  sidebar: "location" | "filters";
  searchPlaceholder: string;
  offering: FilterOffering;
  posting: JavlinPostingCta;
  featuredChipLabel?: string;
  streamChips?: boolean;
  keywordRailLabel?: string;
  belongs?: (item: OpportunityRecord) => boolean;
  countNoun: { one: string; many: string };
  emptyTitle: string;
  emptyDescription: string;
  noResultsTitle?: string;
  noResultsDescription?: string;
};

const SEARCH_LABEL = "Search listings";

function chipLabel(chip: ActiveFilterChip): string {
  const value = Array.isArray(chip.value) ? chip.value.join(", ") : String(chip.value);
  return `${chip.label}: ${value}`;
}

function SkeletonCards({ layout }: { layout: JavlinLayout }) {
  const count = layout === "certification" ? 3 : 3;
  return (
    <div className={layout === "certification" ? "jv-grid jv-grid--certs" : "jv-list"} aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className={`jv-skeleton ${layout === "certification" ? "jv-skeleton--cert" : "jv-skeleton--row"}`}
        />
      ))}
    </div>
  );
}

export default function JavlinOpportunityBrowser({
  categories,
  layout,
  sidebar,
  searchPlaceholder,
  offering,
  posting,
  featuredChipLabel,
  streamChips,
  keywordRailLabel,
  belongs,
  countNoun,
  emptyTitle,
  emptyDescription,
  noResultsTitle = "No listing matches those filters",
  noResultsDescription = "Remove a chip, widen the filters, or reset to see everything open.",
}: Props) {
  const [items, setItems] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [streamEnabled, setStreamEnabled] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetCloseRef = useRef<HTMLButtonElement>(null);
  const { isSaved, toggle: toggleSaved } = useSavedListings();

  const categoriesKey = categories.join("|");

  useEffect(() => {
    let cancelled = false;
    const scopedCategories = categoriesKey.split("|") as OpportunityRecord["category"][];
    setLoading(true);
    setError(null);
    Promise.all(scopedCategories.map((category) => getOpportunities(category))).then((results) => {
      if (cancelled) return;
      const merged: OpportunityRecord[] = [];
      const seen = new Set<string>();
      let firstError: string | null = null;
      for (const result of results) {
        if (result.error && !firstError) firstError = result.error;
        for (const item of result.data) {
          if (seen.has(item.id)) continue;
          seen.add(item.id);
          merged.push(item);
        }
      }
      setItems(merged);
      setError(firstError);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [categoriesKey, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    void opportunitiesStreamAvailable().then((available) => {
      if (!cancelled) setStreamEnabled(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    sheetCloseRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSheetOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen]);

  const owned = useMemo(
    () => (belongs ? items.filter((item) => belongs(item)) : items),
    [items, belongs]
  );

  const options: FilterOptions = useMemo(() => deriveFilterOptions(owned), [owned]);
  const { filters, setFilters, resetFilters, restored } = useOpportunityFilters(
    options,
    !loading && owned.length > 0,
    streamEnabled,
    offering
  );

  const { items: visible, openTotal } = useMemo(
    () => applyOpportunityFilters(owned, filters, search, streamEnabled),
    [owned, filters, search, streamEnabled]
  );

  const showReset = !isDefaultFilters(filters) || search.length > 0;
  const activeChips = activeFilterChips(filters);
  const streamValues = streamChips && streamEnabled ? options.stream.slice(0, 4) : [];
  const areaValues = keywordRailLabel ? options.fields.slice(0, 4) : [];
  const quickLabel = keywordRailLabel || "Browse";
  const promo =
    posting.below && /free|limited/i.test(posting.below)
      ? "Free for a limited time"
      : posting.above && /free|limited/i.test(posting.above)
        ? "Free for a limited time"
        : null;

  function handleReset() {
    setSearch("");
    resetFilters();
  }

  function removeChip(chip: ActiveFilterChip) {
    setFilters(filtersWithoutChip(filters, chip));
  }

  function toggleFeatured() {
    setFilters({ ...filters, featuredOnly: !filters.featuredOnly });
  }

  function toggleStream(value: string) {
    setFilters({ ...filters, stream: filters.stream === value ? "" : value });
  }

  function toggleArea(value: string) {
    setFilters({ ...filters, fields: toggleFacetValue(filters.fields, value) });
  }

  const countText = formatListingCount({
    loading,
    filtered: showReset,
    visibleCount: visible.length,
    openTotal,
    countNoun,
  });

  const rail = sidebar === "filters" ? (
    <JavlinCertificationFiltersRail
      items={owned}
      filters={filters}
      options={options}
      onChange={setFilters}
    />
  ) : (
    <JavlinLocationRail
      items={owned}
      filters={filters}
      onChange={setFilters}
      showRemote={layout === "internship" || layout === "competition"}
    />
  );

  function renderCard(item: OpportunityRecord) {
    const shared = { item, saved: isSaved(item.id), onToggleSave: toggleSaved };
    switch (layout) {
      case "internship":
        return <JavlinInternshipCard key={item.id} {...shared} />;
      case "research":
        return <JavlinResearchCard key={item.id} {...shared} />;
      case "competition":
        return <JavlinCompetitionCard key={item.id} {...shared} />;
      case "certification":
        return <JavlinCertificationCard key={item.id} {...shared} />;
    }
  }

  const resultsClass = layout === "certification" ? "jv-grid jv-grid--certs" : "jv-list";

  return (
    <div className="jv-browser" data-layout={layout}>
      <div className="jv-toolbar">
        <div className="jv-search">
          <label className="sr-only" htmlFor="jv-listing-search">
            {SEARCH_LABEL}
          </label>
          <Icon name="search" className="jv-search__icon" aria-hidden="true" />
          <input
            id="jv-listing-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchPlaceholder}
            className="jv-search__input"
            autoComplete="off"
          />
          {search && (
            <button
              type="button"
              className="jv-search__clear"
              aria-label="Clear search"
              onClick={() => setSearch("")}
            >
              <Icon name="close" className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        {promo && <span className="jv-promo">{promo}</span>}
        <a href={ORGANIZER_FORM_URL} {...EXTERNAL_LINK_PROPS} className="jv-cta">
          {posting.label}
          <Icon name="arrow-up-right" className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>

      <div className="jv-quickrow">
        <span className="jv-quickrow__label">{quickLabel}</span>
        <div className="jv-quickrow__chips" role="group" aria-label={quickLabel}>
          {featuredChipLabel && (
            <button
              type="button"
              aria-pressed={filters.featuredOnly}
              onClick={toggleFeatured}
              className={`jv-chipbtn ${filters.featuredOnly ? "is-on" : ""}`}
            >
              <Icon name="star" className="h-3.5 w-3.5" aria-hidden="true" />
              {featuredChipLabel}
            </button>
          )}
          {streamValues.map((value) => {
            const on = filters.stream === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStream(value)}
                className={`jv-chipbtn ${on ? "is-on" : ""}`}
              >
                {value}
              </button>
            );
          })}
          {areaValues.map((value) => {
            const on = filters.fields.includes(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                onClick={() => toggleArea(value)}
                className={`jv-chipbtn ${on ? "is-on" : ""}`}
              >
                {value}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="jv-filters-toggle"
          aria-expanded={sheetOpen}
          aria-haspopup="dialog"
          onClick={() => setSheetOpen(true)}
        >
          <Icon name="filter" className="h-4 w-4" aria-hidden="true" />
          Filters
          {activeChips.length > 0 && <span className="jv-filters-toggle__count">{activeChips.length}</span>}
        </button>
      </div>

      {activeChips.length > 0 && (
        <div className="jv-active-filters" role="group" aria-label="Active filters">
          <ul className="jv-active-filters__list">
            {activeChips.map((chip) => (
              <li key={chip.key + chipLabel(chip)}>
                <button
                  type="button"
                  className="jv-active-chip"
                  onClick={() => removeChip(chip)}
                  aria-label={`Remove filter ${chipLabel(chip)}`}
                >
                  {chipLabel(chip)}
                  <Icon name="close" className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {showReset && (
            <button type="button" className="jv-reset" onClick={handleReset}>
              Reset
            </button>
          )}
        </div>
      )}

      <div className="jv-layout">
        <div className="jv-rail-col">{rail}</div>
        <div className="jv-results">
          <p className={`jv-result-count ${showReset ? "" : "jv-sr-only"}`} role="status" aria-live="polite">
            {countText}
          </p>

          {loading ? (
            <SkeletonCards layout={layout} />
          ) : error && owned.length === 0 ? (
            <div className="jv-state jv-state--error" role="alert">
              <Icon name="alert-triangle" className="h-6 w-6" aria-hidden="true" />
              <h2 className="jv-state__title">We couldn&apos;t load these listings</h2>
              <p className="jv-state__body">{error}</p>
              <button
                type="button"
                className="jv-btn jv-btn--ghost"
                onClick={() => setReloadKey((value) => value + 1)}
              >
                Try again
              </button>
            </div>
          ) : owned.length === 0 ? (
            <div className="jv-state">
              <h2 className="jv-state__title">{emptyTitle}</h2>
              <p className="jv-state__body">{emptyDescription}</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="jv-state">
              <h2 className="jv-state__title">{noResultsTitle}</h2>
              <p className="jv-state__body">{noResultsDescription}</p>
              <button type="button" className="jv-btn jv-btn--ghost" onClick={handleReset}>
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className={resultsClass}>
                {visible.map((item) => renderCard(item))}
                {layout === "certification" && (
                  <JavlinListCard
                    title="Know a great certification?"
                    subtitle="Free for a limited time"
                    label="List it"
                  />
                )}
              </div>
              {layout === "competition" && <JavlinHostRow />}
            </>
          )}

          {!loading && !error && !restored && owned.length > 0 && (
            <p className="jv-sr-only" aria-live="polite">
              Saved filters are being restored.
            </p>
          )}
        </div>
      </div>

      {sheetOpen && (
        <div className="jv-sheet-backdrop" onClick={() => setSheetOpen(false)}>
          <div
            className="jv-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={sidebar === "filters" ? "Filters" : "Location filters"}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="jv-sheet__head">
              <h2 className="jv-sheet__title">{sidebar === "filters" ? "Filters" : "Location"}</h2>
              <button
                ref={sheetCloseRef}
                type="button"
                className="jv-sheet__close"
                aria-label="Close filters"
                onClick={() => setSheetOpen(false)}
              >
                <Icon name="close" className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {rail}
            <button
              type="button"
              className="jv-btn jv-btn--primary jv-btn--block"
              onClick={() => setSheetOpen(false)}
            >
              Show {visible.length} {visible.length === 1 ? "result" : "results"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
