import {rememberTrendingCard} from "../lib/trendingTransition";
import { useEffect, useRef, useState } from "react";
import { Link } from "../lib/router";
import { opportunityHref } from "../lib/opportunityRoute";
import { getFeaturedOpportunities, getOpportunities } from "../lib/dataAccess";
import { getPublishedEvents } from "../lib/eventsAccess";
import { deadlineInstant, deadlinePillState, eventRegistrationClosed, formatDeadlineInIst } from "../lib/deadline";
import Icon from "./Icon";

import { searchKey, searchWords } from "../lib/discoveryLinks";
import SaveButton from "./opportunities/SaveButton";
import { useSavedListings } from "../hooks/useSavedListings";
import { listingFacts } from "../lib/opportunityFacts";
import { useDeadlineNow } from "../hooks/useDeadlineNow";

type Listing = {
  id: string; title: string; organization: string; href: string; image: string | null;
  keywords: string; kind: string; benefit?: string | null; tone?: string; deadline: number | null;
};

function ListingCard({ item, saved, toggle, compact = false, priority = false, onBroken }: {
  item: Listing; saved: boolean; toggle: (id: string) => void; compact?: boolean; priority?: boolean;
  onBroken?: (href: string) => void;
}) {
  const now = useDeadlineNow(item.deadline);
  const remaining = deadlinePillState(item.deadline, now);
  return (
    <article className={compact ? "trend-card is-result" : "trend-card"}>
      <Link className="trend-card__link" href={item.href} onClick={compact ? undefined : rememberTrendingCard}>
        {!compact && item.image && (
          <div className="trend__poster">
            <img src={item.image} alt="" decoding="async" loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
              onError={() => onBroken?.(item.href)} />
          </div>
        )}
        <div className="trend-card__copy">
          <small>{item.kind}</small>
          <h3>{item.title}</h3>
          <p>{item.organization}</p>
          <div className="trend-card__bottom">
            {item.benefit && <b className={`trend-value is-${item.tone}`}>{(item.tone==="cash"||item.tone==="pay") && <Icon name="banknote"/>}{item.benefit}</b>}
            {remaining && <span><Icon name="clock" />{remaining.label}</span>}
          </div>
        </div>
      </Link>
      <SaveButton item={item} saved={saved} onToggleSave={toggle} />
    </article>
  );
}

function PosterStrip({ items, loading, expanded, overflow, onOverflow, onBroken, saves, paused }: {
  saves: ReturnType<typeof useSavedListings>;
  items: Listing[];
  loading: boolean;
  expanded: boolean;
  overflow: boolean;
  paused: boolean;
  onOverflow: (value: boolean) => void;
  onBroken: (href: string) => void;
}) {
  const track = useRef<HTMLDivElement>(null);

  function step(direction: number) {
    const row = track.current;
    if (!row || !row.children[1]) return;
    const distance = row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    const end = row.scrollWidth - row.clientWidth;
    let left = row.scrollLeft + distance * direction;
    if (direction > 0 && row.scrollLeft >= end - 2) left = 0;
    if (direction < 0 && row.scrollLeft <= 2) left = end;
    row.scrollTo({ left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  useEffect(() => {
    const row = track.current;
    if (!row || expanded || loading) return;
    const resize = new ResizeObserver(() => onOverflow(row.scrollWidth > row.clientWidth + 2));
    resize.observe(row);
    return () => resize.disconnect();
  }, [items.length, expanded, loading, onOverflow]);

  // Reset the full reading interval after any interaction, even a partial swipe.
  useEffect(() => {
    const row = track.current;
    if (!row || paused || !overflow || expanded || loading) return;
    let timer: number | undefined;
    let visible = false;
    let touching = false;
    let hovering = false;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!visible || touching || hovering || document.hidden || row.parentElement?.matches(":focus-within")) return;
      timer = window.setTimeout(() => {
        if (!document.querySelector('dialog[open], [aria-modal="true"], .mobile-section-bar [aria-expanded="true"]')) step(1);
        schedule();
      }, 4800);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio >= .35;
      schedule();
    }, {threshold: [0, .35]});
    observer.observe(row);
    const events = new AbortController();
    const opts = { signal: events.signal, passive: true };
    row.addEventListener("pointerenter", e => { hovering = e.pointerType === "mouse"; schedule(); }, opts);
    row.addEventListener("pointerleave", () => { hovering = false; schedule(); }, opts);
    row.addEventListener("pointerdown", () => { touching = true; schedule(); }, opts);
    const end = () => { if (touching) { touching = false; schedule(); } };
    window.addEventListener("pointerup", end, opts);
    window.addEventListener("pointercancel", end, opts);
    row.addEventListener("scroll", schedule, opts);
    row.parentElement?.addEventListener("focusin", schedule, opts);
    row.parentElement?.addEventListener("focusout", () => queueMicrotask(schedule), opts);
    document.addEventListener("visibilitychange", schedule, opts);
    return () => { window.clearTimeout(timer); observer.disconnect(); events.abort(); };
  }, [loading, overflow, expanded, paused, items.length]);

  return (
    <div className="trend" data-swipe-ignore>
      <div id="trending-list" ref={track} className={`trend__row no-scrollbar${expanded ? " is-expanded" : ""}`}
        aria-busy={loading}>
        {loading ? Array.from({ length: 6 }, (_, i) =>
          <div key={i} className="trend-placeholder" aria-hidden="true">
            <div className="trend__poster skeleton-shimmer" />
            <div className="trend-placeholder__copy"><i/><i/><i/></div>
          </div>
        ) : items.map((item,index) => (
          <ListingCard key={item.href} item={item} priority={index===0} saved={saves.isSaved(item.id)}
            toggle={saves.toggle} onBroken={onBroken} />
        ))}
      </div>
      {!expanded && !loading && overflow && ([-1, 1] as const).map((direction) => (
        <button type="button" key={direction} className={`trending-arrow ${direction < 0 ? "is-prev" : "is-next"}`}
          onClick={() => step(direction)}
          data-hint="" aria-label={`${direction < 0 ? "Previous" : "Next"} trending opportunities`}>
          <Icon name="chevron-down" strokeWidth={3} className={direction < 0 ? "rotate-90" : "-rotate-90"} />
        </button>
      ))}
    </div>
  );
}

export default function FeaturedOpportunityTicker({ searchTerm = "" }: { searchTerm?: string }) {
  const saves = useSavedListings();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setPaused(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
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
            const start = deadlineInstant(event.startsAt, null);
            items.push({ id: "event:" + event.id, kind: "Event", benefit: event.reward || event.ticketPrice || (start ? formatDeadlineInIst(start) : undefined),
              tone: "event", deadline: deadlineInstant(null, event.registrationDeadline), title: event.title, organization: event.organizer, image: event.imageUrl,
              href: `/events?event=${encodeURIComponent(event.id)}`, keywords: searchKey(["event", event.city, event.category, event.mode, event.venue, event.description, event.eligibility].join(" ")) });
          }
        }
        // Keep featured events and competitions first without disturbing their publishing order.
        const offers = [...opportunities.data];
        if (!searching) offers.sort((a, b) => Number(b.category === "competition") - Number(a.category === "competition"));
        for (const item of offers) {
          const facts = listingFacts(item);
          const value = facts.find(f => f.key === "prize") ?? facts.find(f => f.key === "stipend");
          items.push({
            id: item.id, kind: item.category, deadline: deadlineInstant(item.deadlineAt, item.deadline),
            benefit: value?.key === "prize" ? value.value + " prize" : value?.value,
            tone: value?.tone, href: opportunityHref(item.id), title: item.title, organization: item.organization,
            image: item.imageUrl, keywords: searchKey([item.category, item.location, item.mode, item.description, item.eligibility, item.field, item.duration, ...item.eligibleCourses].join(" ")),
          });
        }
        setListings(items);
        setFailed(Boolean(opportunities.error) || events.status === "error");
      }).catch(() => { if (!cancelled) setFailed(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [searching,attempt]);

  const words = searchWords(query);
  const items = listings.filter((item) => searching
    ? words.length > 0 && words.every(term => item.keywords.includes(term) || searchKey([item.title, item.organization, item.benefit].join(" ")).includes(term))
    : item.image?.trim() && !broken.includes(item.href));

  if (!loading && !items.length && !searching && !failed) return null;
  return (
    <section className="on-navy tone-dark" aria-label={searching ? "Search results" : "Trending opportunities"}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="trend-heading" tabIndex={-1}>
          {searching ? "Opportunities and events" : <button className="trend-toggle" type="button"
            aria-expanded={expanded} aria-controls="trending-list" onClick={()=>setExpanded(!expanded)}>
              Trending now <Icon name="chevron-down" />
          </button>}
        </h2>
        {!searching && !loading && items.length>0 && (
          <div className="trend-controls">
          <button type="button" className="link-pill" aria-controls="trending-list" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show less" : "View all"} <Icon name={expanded ? "chevron-up" : "arrow-up-right"} className="h-4 w-4" />
          </button>
          </div>
        )}
      </div>
      {failed && <p role="alert" className="py-2 text-sm">Some listings couldn’t load.{" "}
        <button type="button" onClick={event => {
          event.currentTarget.closest("section")?.querySelector<HTMLElement>(".trend-heading")?.focus();
          setAttempt(n => n + 1);
        }} className="min-h-[44px] px-2 font-bold underline">Retry listings</button></p>}
      {searching ? (
        <div className="grid gap-2 sm:grid-cols-2" aria-live="polite">
          {loading ? "Searching…" : !items.length && !failed ? "No matching opportunities or events." : items.map((item) => (
            <ListingCard key={item.href} compact item={item} saved={saves.isSaved(item.id)} toggle={saves.toggle} />
          ))}
        </div>
      ) : (
        <PosterStrip paused={paused} saves={saves} items={items} loading={loading} expanded={expanded} overflow={overflow} onOverflow={setOverflow}
          onBroken={(href) => setBroken((old) => [...old, href])} />
      )}
    </section>
  );
}
