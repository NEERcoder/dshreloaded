import { useEffect, useMemo, useState } from "react";
import { Link } from "../lib/router";
import { opportunityHref } from "../lib/opportunityRoute";
import { getFeaturedOpportunities, getOpportunities, type OpportunityRecord } from "../lib/dataAccess";
import { useScrollReveal } from "../hooks/useScrollReveal";
import OpportunityCarousel from "./home/OpportunityCarousel";
import Icon from "./Icon";

/** The section's call to action, restored alongside the horizontal heading. */
function ViewAllLink() {
  return (
    <Link
      href="/opportunities/internships"
      className="link-pill group w-fit shrink-0 max-sm:min-w-0 max-sm:shrink max-sm:justify-end max-sm:gap-1 max-sm:px-2.5 max-sm:text-right max-sm:text-[11px] max-sm:leading-tight"
    >
      View all{" "}
      <Icon name="arrow" className="h-3.5 w-3.5 shrink-0 max-sm:h-3 max-sm:w-3 max-sm:-rotate-45" />
    </Link>
  );
}

/**
 * The Trending section. The orange heading and its live dot sit above the
 * carousel; the arrows, track and loading state live in `OpportunityCarousel`.
 */
export default function FeaturedOpportunityTicker({ searchTerm = "" }: { searchTerm?: string }) {
  const [items, setItems] = useState<OpportunityRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { ref: sectionRef, isVisible } = useScrollReveal<HTMLElement>({ threshold: 0.05 });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setItems([]);
    const request = searchTerm.trim() ? getOpportunities() : getFeaturedOpportunities();
    request
      .then((result) => {
        if (cancelled) return;
        if (result.error) {
          setLoadError("Please try again in a moment.");
          setItems([]);
        } else {
          setItems(result.data ?? []);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("Please try again in a moment.");
        setItems([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [searchTerm]);

  const visibleItems = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      [item.title, item.organization, item.category, item.mode, item.location]
        .filter(Boolean)
        .some((value) => value!.toLocaleLowerCase().includes(query))
    );
  }, [items, searchTerm]);

  if (!loading && visibleItems.length === 0 && !searchTerm.trim() && !loadError) return null;

  return (
    <section
      ref={sectionRef}
      className={`on-navy tone-dark reveal pb-6 pt-1 sm:pb-8 sm:pt-2 lg:pb-9 ${isVisible ? "is-visible" : ""}`}
      aria-label="Trending opportunities"
    >
      <div className="container-px mb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 max-sm:flex-nowrap max-sm:gap-x-2">
          <h2 className="eyebrow flex items-center gap-2 text-2xl max-sm:text-xl">
            <span className="live-dot" aria-hidden="true" />
            {searchTerm.trim() ? "Search results" : "Trending now"}
          </h2>
          {searchTerm.trim() ? (
            <Link href="/opportunities" className="link-pill group w-fit shrink-0">
              Browse all opportunities
              <Icon name="arrow" className="h-3.5 w-3.5 shrink-0" />
            </Link>
          ) : <ViewAllLink />}
        </div>
      </div>

      <div className="container-px">
        {loadError ? (
          <p role="alert" className="rounded-xl border border-white/15 bg-white/10 p-4 text-sm text-white">
            Opportunities could not be loaded: {loadError}
          </p>
        ) : !loading && visibleItems.length === 0 ? (
          <p role="status" className="rounded-xl border border-white/15 bg-white/10 p-4 text-sm text-white">
            No opportunities match “{searchTerm.trim()}”. Try another search.
          </p>
        ) : (
          <OpportunityCarousel items={visibleItems} trending={{ loading }} />
        )}
      </div>

      <ul className="sr-only">
        {visibleItems.map((item) => (
          <li key={item.id}>
            <Link href={opportunityHref(item.id)}>{item.title} at {item.organization}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
