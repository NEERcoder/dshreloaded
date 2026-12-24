import { useEffect, useRef, useState } from "react";
import { Link } from "../lib/router";
import { opportunityHref } from "../lib/opportunityRoute";
import { getFeaturedOpportunities, getOpportunities } from "../lib/dataAccess";
import { getPublishedEvents } from "../lib/eventsAccess";
import { eventRegistrationClosed } from "../lib/deadline";
import Icon from "./Icon";

type Listing = { title: string; organization: string; href: string; image: string | null; keywords: string };

function PosterStrip({ items, loading, expanded, overflow, onOverflow, onBroken }: {
  items: Listing[];
  loading: boolean;
  expanded: boolean;
  overflow: boolean;
  onOverflow: (value: boolean) => void;
  onBroken: (href: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const lastInteraction = useRef(0);

  function step(direction: number) {
    const row = track.current;
    if (!row || !row.children[1]) return;
    const distance = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    const end = row.scrollWidth - row.clientWidth;
    let left = row.scrollLeft + distance * direction;
    if (direction > 0 && row.scrollLeft >= end - 2) left = 0;
    if (direction < 0 && row.scrollLeft <= 2) left = end;
    row.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    lastInteraction.current = Date.now();
  }

  useEffect(() => {
    const row = track.current;
    if (!row || expanded || loading) return;
    const resize = new ResizeObserver(() => onOverflow(row.scrollWidth > row.clientWidth + 2));
    resize.observe(row);
    const timer = window.setInterval(() => {
      if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches ||
          row.parentElement?.matches(":hover, :focus-within") || Date.now() - lastInteraction.current < 4000) return;
      if (row.scrollWidth > row.clientWidth + 2) step(1);
    }, 5000);
    return () => { resize.disconnect(); window.clearInterval(timer); };
  }, [items.length, expanded, loading, onOverflow]);

  return (
    <div className="trend" data-swipe-ignore>
      <div ref={track} className={`trend__row no-scrollbar${expanded ? " is-expanded" : ""}`}
        aria-busy={loading} onScroll={() => { lastInteraction.current = Date.now(); }}>
        {loading ? Array.from({ length: 5 }, (_, i) =>
          <div key={i} className="trend__poster skeleton-shimmer" aria-hidden="true" />
        ) : items.map((item) => (
          <Link key={item.href} className="trend__poster" href={item.href}
            aria-label={`${item.title} by ${item.organization}`}>
            <img className="trend__bleed" src={item.image!} alt="" aria-hidden="true" loading="lazy" />
            <img src={item.image!} alt={`${item.title} poster`} decoding="async" loading="lazy"
              onError={() => onBroken(item.href)} />
          </Link>
        ))}
      </div>
      {!expanded && !loading && overflow && ([-1, 1] as const).map((direction) => (
        <button type="button" key={direction} className={`trending-arrow ${direction < 0 ? "is-prev" : "is-next"}`}
          onClick={() => step(direction)}
          aria-label={`${direction < 0 ? "Previous" : "Next"} trending opportunities`}>
          <Icon name="chevron-down" strokeWidth={3} className={direction < 0 ? "rotate-90" : "-rotate-90"} />
        </button>
      ))}
    </div>
  );
}

export default function FeaturedOpportunityTicker({ searchTerm = "" }: { searchTerm?: string }) {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [broken, setBroken] = useState<string[]>([]);
  const query = searchTerm.trim().toLowerCase();
  const searching = Boolean(query);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setExpanded(false);
    setFailed(false);
    Promise.all([searching ? getOpportunities() : getFeaturedOpportunities(), getPublishedEvents()])
      .then(([opportunities, events]) => {
        if (cancelled) return;
        const items: Listing[] = [];
        if (events.status === "ok") {
          for (const event of events.events) {
            if (!searching && !event.featured) continue;
            if (eventRegistrationClosed(event)) continue;
            items.push({ title: event.title, organization: event.organizer, image: event.imageUrl,
              href: `/events?event=${encodeURIComponent(event.id)}`, keywords: ["event", event.city, event.category, event.mode].join(" ") });
          }
        }
        // Keep featured events and competitions first without disturbing their publishing order.
        const offers = [...opportunities.data];
        if (!searching) offers.sort((a, b) => Number(b.category === "competition") - Number(a.category === "competition"));
        for (const item of offers) {
          items.push({
            href: opportunityHref(item.id), title: item.title, organization: item.organization,
            image: item.imageUrl, keywords: [item.category, item.location, item.mode].join(" "),
          });
        }
        setListings(items);
        setFailed(Boolean(opportunities.error) || events.status === "error");
      }).catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [searching]);

  const items = listings.filter((item) => searching
    ? [item.title, item.organization, item.keywords].some((value) => value.toLowerCase().includes(query))
    : item.image?.trim() && !broken.includes(item.href));

  if (!loading && !items.length && !searching && !failed) return null;
  return (
    <section className="on-navy tone-dark" aria-label={searching ? "Search results" : "Trending opportunities"}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="eyebrow flex items-center gap-2">
          <span className="live-dot" aria-hidden="true" />
          {searching ? "Search results" : "Trending now"}
        </h2>
        {!searching && !loading && (overflow || expanded) && (
          <button type="button" className="link-pill" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show less" : "View all"} <Icon name={expanded ? "close" : "grid"} className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {failed && <p role="alert" className="py-2 text-sm">Some opportunities couldn't load. Please try again later.</p>}
      {searching ? (
        <div className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          {loading ? "Searching…" : !items.length && !failed ? "No matches. Try a different search." : items.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/20">
              <strong>{item.title}</strong><span className="block text-xs">{item.organization}</span>
            </Link>
          ))}
        </div>
      ) : (
        <PosterStrip items={items} loading={loading} expanded={expanded} overflow={overflow} onOverflow={setOverflow}
          onBroken={(href) => setBroken((old) => [...old, href])} />
      )}
    </section>
  );
}
