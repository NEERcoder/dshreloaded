import { useMemo, useState } from "react";
import Icon from "../../Icon";
import { toggleFacetValue, type CompensationChoice, type FilterOptions, type OpportunityFilters } from "../../../lib/opportunityFilters";
import { compensationState } from "../../../lib/prize";
import type { OpportunityRecord } from "../../../lib/dataAccess";

const POPULAR_COUNT = 3;

function rankLocations(items: OpportunityRecord[]): { value: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const value = (item.location ?? "").trim();
    if (!value) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

const COST_CHOICES: { value: Exclude<CompensationChoice, "" | "unstated">; label: string }[] = [
  { value: "unpaid", label: "Free" },
  { value: "paid", label: "Paid" },
];

export function JavlinLocationRail({
  items,
  filters,
  onChange,
  showRemote,
}: {
  items: OpportunityRecord[];
  filters: OpportunityFilters;
  onChange: (next: OpportunityFilters) => void;
  showRemote: boolean;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);

  const ranked = useMemo(() => rankLocations(items), [items]);
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? ranked.filter((entry) => entry.value.toLowerCase().includes(needle))
    : ranked;
  const visible = needle || expanded ? matches : matches.slice(0, POPULAR_COUNT);
  const searchId = "jv-location-search";

  function toggleCity(value: string) {
    onChange({ ...filters, locations: toggleFacetValue(filters.locations, value) });
  }

  return (
    <aside className="jv-rail" aria-label="Location filters">
      <h2 className="jv-rail__title">Location</h2>

      {showRemote && (
        <button
          type="button"
          role="switch"
          aria-checked={filters.remoteOnly}
          onClick={() => onChange({ ...filters, remoteOnly: !filters.remoteOnly })}
          className={`jv-switch ${filters.remoteOnly ? "is-on" : ""}`}
        >
          <span>Remote only</span>
          <span className="jv-switch__track" aria-hidden="true">
            <span className="jv-switch__knob" />
          </span>
        </button>
      )}

      <div className="jv-rail-search">
        <label className="sr-only" htmlFor={searchId}>
          Search locations
        </label>
        <Icon name="search" className="jv-rail-search__icon" aria-hidden="true" />
        <input
          id={searchId}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search location"
          className="jv-rail-search__input"
        />
      </div>

      <p className="jv-rail__label">
        {needle
          ? `${matches.length} ${matches.length === 1 ? "place" : "places"} match “${query.trim()}”`
          : expanded
            ? "All places"
            : "Popular places"}
      </p>

      {visible.length === 0 ? (
        <p className="jv-rail__empty">
          {needle
            ? "No listing in this feed names that place. Clear the search to see the rest."
            : "No location is stated for the listings in this feed yet."}
        </p>
      ) : (
        <ul className="jv-place-list">
          {visible.map((entry) => {
            const on = filters.locations.includes(entry.value);
            return (
              <li key={entry.value}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleCity(entry.value)}
                  className={`jv-place ${on ? "is-on" : ""}`}
                >
                  <span className="jv-place__name">{entry.value}</span>
                  <span className="jv-place__count">{entry.count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!needle && ranked.length > POPULAR_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="jv-rail__more"
        >
          {expanded ? "Fewer places" : `More places (${ranked.length - POPULAR_COUNT})`}
          <Icon name="chevron-down" className={`h-3.5 w-3.5 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      )}
    </aside>
  );
}

export function JavlinCertificationFiltersRail({
  items,
  filters,
  options,
  onChange,
}: {
  items: OpportunityRecord[];
  filters: OpportunityFilters;
  options: FilterOptions;
  onChange: (next: OpportunityFilters) => void;
}) {
  const costStates = useMemo(() => {
    const present = new Set<string>();
    for (const item of items) present.add(compensationState(item.stipend));
    return present;
  }, [items]);
  const costChoices = COST_CHOICES.filter((choice) => costStates.has(choice.value));
  const modes = options.modes;

  if (modes.length === 0 && costChoices.length === 0) {
    return (
      <aside className="jv-rail" aria-label="Filters">
        <h2 className="jv-rail__title">Filters</h2>
        <p className="jv-rail__empty">No filters are available for the certifications in this feed yet.</p>
      </aside>
    );
  }

  return (
    <aside className="jv-rail" aria-label="Filters">
      <h2 className="jv-rail__title">Filters</h2>

      {modes.length > 0 && (
        <fieldset className="jv-rail__group">
          <legend className="jv-rail__label">Mode</legend>
          <div className="jv-rail__options">
            {modes.map((mode) => {
              const on = filters.modes.includes(mode);
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChange({ ...filters, modes: toggleFacetValue(filters.modes, mode) })}
                  className={`jv-option ${on ? "is-on" : ""}`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {costChoices.length > 0 && (
        <fieldset className="jv-rail__group">
          <legend className="jv-rail__label">Cost</legend>
          <div className="jv-rail__options">
            {costChoices.map((choice) => {
              const on = filters.compensation === choice.value;
              return (
                <button
                  key={choice.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    onChange({
                      ...filters,
                      compensation: on ? "" : choice.value,
                    })
                  }
                  className={`jv-option ${on ? "is-on" : ""}`}
                >
                  {choice.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
    </aside>
  );
}
