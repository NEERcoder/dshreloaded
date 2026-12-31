import "./events.css";
import Passes from "./Passes";
import {expandTrendingDetail} from "../lib/trendingTransition";
import { EXTERNAL_LINK_PROPS, ORGANIZER_FORM_URL } from "../lib/organizerCta";
import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../components/Icon";
import PageShell from "../components/PageShell";
import OrganizationMark from "../components/OrganizationMark";
import { Link, useLocation } from "../lib/router";
import { SkeletonOpportunityGrid } from "../components/Skeleton";
import { deadlineInstant, eventRegistrationClosed, formatDeadlineInIst } from "../lib/deadline";
import { sanitizeExternalUrl } from "../lib/urlSafety";
import { selectedEventId } from "../lib/sidebarNav";
import { getPublishedEvent, getPublishedEvents, type EventRecord, type EventsRead } from "../lib/eventsAccess";
import { useSectionSearch } from "../context/SectionSearchContext";

const eventTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short",
});

function dateRange(event: EventRecord): string | null {
  const start = deadlineInstant(event.startsAt, null);
  const end = deadlineInstant(event.endsAt, null);
  if (start === null && end === null) return null;
  if (start !== null && end !== null && end >= start && "formatRange" in eventTime && typeof eventTime.formatRange === "function") {
    return eventTime.formatRange(start, end) + " IST";
  }
  const from = start === null ? null : formatDeadlineInIst(start);
  const to = end === null ? null : formatDeadlineInIst(end);
  if (from && to) return `${from} → ${to}`;
  return from ?? to ?? null;
}

/** "Open to all" is only claimed when the organiser's own eligibility says so. */
function isOpenForAll(event: EventRecord): boolean {
  const text = (event.eligibility ?? "").trim();
  if (!text) return false;
  return /\bopen (?:to |for )?all\b|\ball colleges\b|\ball students\b|\bany (?:college|student|discipline)\b/i.test(
    text
  );
}

function EventCard({ event, selected = false, priority = false }: { event: EventRecord; selected?: boolean; priority?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Event details change only the query string, so RouteFocus sees the same path.
  useEffect(() => {
    const active = document.activeElement;
    if (selected && (!active || active===document.body || active.tagName==="MAIN")) {
      heading.current?.focus({preventScroll:true});
    }
  }, [selected, event.id]);
  const closed = eventRegistrationClosed(event);
  const range = dateRange(event);
  const tickets = sanitizeExternalUrl(event.ticketUrl);
  const place = [event.city, event.venue].filter(Boolean).join(" · ");

  return (
    <article ref={selected ? expandTrendingDetail : undefined} className={`card group overflow-hidden bg-white p-0 ${selected ? "event-focus" : "event-tile card-interactive"}`}>
      <p className="col-span-full m-0 flex items-center gap-1.5 border-b border-surface-border bg-surface-soft px-3 py-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-600">
        <OrganizationMark name={event.organizer} logo={event.organizationLogoUrl} className="h-7 w-7 rounded-lg" />
        <span className="min-w-0 break-words">{event.organizer}</span>
      </p>
      <div className="listing-poster-zoom relative w-full overflow-hidden bg-surface-soft" style={{ aspectRatio: "4 / 5" }}>
        {event.imageUrl ? (
          <img
            src={event.imageUrl}
            alt={`${event.title} poster`}
            loading={selected || priority ? "eager" : "lazy"}
            fetchPriority={selected || priority ? "high" : "auto"}
            decoding="async"
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="poster-empty flex h-full w-full items-center justify-center px-3 text-center text-[11px] font-extrabold uppercase tracking-[0.16em]">
            {event.category ?? "Event poster"}
          </span>
        )}
      </div>
      <div className="event-summary">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-500">
          <Icon name="calendar" className="h-3.5 w-3.5 shrink-0" />
          {range ?? "Dates to be announced"}
        </p>
        {selected ? <h1 className="card-title" ref={heading} tabIndex={-1}>{event.title}</h1> : <h3 className="card-title">{event.title}</h3>}
        <p className="flex items-start gap-1.5 text-[12px] font-semibold text-ink-600">
          <Icon name="map-pin" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="min-w-0 break-words">
            {place || event.mode || "Venue not stated"}
          </span>
        </p>
        {event.reward && <strong className="event-reward"><Icon name="banknote" className="inline h-5 w-5" /> {event.reward}</strong>}
        {closed && <span className="chip chip-quiet self-start">Registration closed</span>}
        {!closed && !selected && <Link className="btn-primary" href={"/events?event="+event.id} aria-label={`Details & free ticket for ${event.title}`}>Details &amp; free ticket</Link>}
      </div>
      {selected && (
        <div className="event-body">
          {event.description && <p className="whitespace-pre-line">{event.description}</p>}
          {event.eligibility && <p><strong>Eligibility</strong> · {event.eligibility}</p>}
          {tickets && <a className="event-organizer" href={tickets} target="_blank" rel="noreferrer">Organizer details ↗</a>}
          {!closed && <Passes event={event} />}
        </div>
      )}
    </article>
  );
}

export default function EventsPage() {
  const location = useLocation();
  const selected = selectedEventId(location.search);
  const [detail, setDetail] = useState<{ id: string; result: EventsRead } | null>(null);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<EventsRead | null>(null);
  const [search, setSearch] = useSectionSearch("Search events, organisers, formats...");
  const [trendingOnly, setTrendingOnly] = useState(false);
  const [openForAllOnly, setOpenForAllOnly] = useState(false);
  const [city, setCity] = useState("");

  const events = result?.status === "ok" ? result.events : [];
  const fromList = selected ? events.find(event => event.id === selected) : undefined;
  const current = selected && detail?.id === selected ? detail.result : null;
  const currentEvent = fromList ?? (current?.status === "ok" ? current.events[0] : undefined);

  // Keep the filtered list mounted in state. A pasted link may be outside its first page.
  useEffect(() => {
    if (fromList || (!selected && result)) return;
    let active = true;
    if (selected) {
      setDetail(null);
      void getPublishedEvent(selected).then(next => {
        if (active) setDetail({ id: selected, result: next });
      });
    } else {
      void getPublishedEvents().then(next => {
        if (active) setResult(next);
      });
    }
    return () => { active = false; };
  }, [selected, fromList, result, retry]);

  const cities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of events) {
      const value = (event.city ?? "").trim();
      if (!value) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  }, [events]);

  const anyOpenForAll = events.some(isOpenForAll);
  const needle = search.trim().toLowerCase();

  if (selected) {
    return (
      <PageShell title={currentEvent ? currentEvent.title + " | JAVLIN" : "College events | JAVLIN"}
        description={currentEvent?.description || "Browse college events."} backgroundPreset="opportunities">
        <section className="event-detail" data-swipe-ignore>
          <nav aria-label="Event links">
            <Link href="/events" data-return-list><Icon name="arrow-left" className="h-4 w-4" /> All events</Link>
            <Link href="/tickets">My tickets <Icon name="arrow-up-right" className="h-4 w-4" /></Link>
          </nav>
          {currentEvent ? <EventCard key={currentEvent.id} event={currentEvent} selected /> : !current ? (
            <div role="status" className="skeleton-shimmer h-56 rounded-xl"><span className="sr-only">Loading event…</span></div>
          ) : current.status !== "ok" ? (
            <div className="card p-4" role="alert">We couldn’t load this event.
              <button type="button" className="btn-outline-blue ml-2" onClick={() => setRetry(n => n + 1)}>Try again</button>
            </div>
          ) : <p role="status" className="card p-4 text-sm">This event is no longer available.</p>}
        </section>
      </PageShell>
    );
  }

  const visible = events.filter((event) => {
    if (trendingOnly && !event.featured) return false;
    if (openForAllOnly && !isOpenForAll(event)) return false;
    if (city && (event.city ?? "") !== city) return false;
    if (needle) {
      const haystack = `${event.title} ${event.organizer} ${event.description} ${event.category ?? ""}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });

  const loading = result === null;

  return (
    <PageShell
      title="College Events | JAVLIN"
      description="Fests, workshops and cultural nights from colleges across India."
      backgroundPreset="opportunities"
    >
      <section className="events-hub feed-band bg-surface-soft border-b border-surface-border pt-3 pb-5 sm:pt-4 sm:pb-6">
        <div className="container-px max-w-7xl mx-auto">
          <div className="jv-toolbar jv-hide-mobile">
            <div className="jv-search">
              <label className="sr-only" htmlFor="events-search">Search events</label>
              <Icon name="search" className="jv-search__icon"/>
              <input id="events-search" type="search" value={search} className="jv-search__input"
                onChange={event=>setSearch(event.target.value)} placeholder="Search events, organisers, formats…"/>
            </div>
          </div>
          <div className="event-controls" data-swipe-ignore>
            <Link href="/tickets" className="btn-primary shrink-0">My tickets</Link>
            {events.length > 0 && <>
              <button
                type="button"
                aria-pressed={trendingOnly}
                onClick={() => setTrendingOnly((value) => !value)}
                className={`chip-toggle ${trendingOnly ? "is-on" : ""}`}
              >
                <Icon name="star" className="h-3.5 w-3.5" />
                Trending
              </button>
              {anyOpenForAll && (
                <button
                  type="button"
                  aria-pressed={openForAllOnly}
                  onClick={() => setOpenForAllOnly((value) => !value)}
                  className={`chip-toggle ${openForAllOnly ? "is-on" : ""}`}
                >
                  Open for all
                </button>
              )}
            </>}
          </div>

          <div className="feed-layout mt-2" data-cities={loading || cities.length > 0}>
            {loading && <div className="location-rail event-rail-placeholder" aria-hidden="true">
              <div className="skeleton-shimmer"/>
            </div>}
            {cities.length > 0 && <aside className="location-rail" aria-label="Event locations">
                  <h4 className="rail-title"><Icon name="map-pin"/> Location</h4>
                  <ul className="mt-1 space-y-1.5">
                    <li>
                      <button
                        type="button"
                        aria-pressed={city === ""}
                        onClick={() => setCity("")}
                        className={`rail-city ${city === "" ? "is-on" : ""}`}
                      >
                        <span>All cities</span>
                        <span className="rail-city__count">{events.length}</span>
                      </button>
                    </li>
                    {cities.map((entry) => (
                      <li key={entry.value}>
                        <button
                          type="button"
                          aria-pressed={city === entry.value}
                          onClick={() => setCity(city === entry.value ? "" : entry.value)}
                          className={`rail-city ${city === entry.value ? "is-on" : ""}`}
                        >
                          <span className="min-w-0 truncate">{entry.value}</span>
                          <span className="rail-city__count">{entry.count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
            </aside>}

            <div className="feed-scroll min-w-0">
              {loading ? (
                <SkeletonOpportunityGrid count={6} />
              ) : result?.status === "unavailable" ? (
                <div className="card border-dashed p-6 text-center bg-white sm:p-10">
                  <Icon name="calendar" className="mx-auto h-8 w-8 text-ink-400" />
                  <p className="mt-3 text-base font-bold text-ink-900">
                    College events are temporarily unavailable
                  </p>
                  <p className="mx-auto mt-1 max-w-xl text-sm text-ink-500">
                    Try again later or explore competitions and hackathons.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    <Link href="/opportunities/competitions" className="btn-outline-blue text-[13px]">
                      Open competitions
                    </Link>
                    <Link href="/hackathons" className="btn-outline-blue text-[13px]">
                      Hackathons
                    </Link>
                    <Link href="/field" className="btn-ghost text-[13px]">
                      Campus teams &amp; FIELD
                    </Link>
                  </div>
                </div>
              ) : result?.status === "error" ? (
                <div className="card border-dashed p-6 text-center bg-white sm:p-10">
                  <Icon name="alert-triangle" className="mx-auto h-8 w-8 text-brand-red-ink" />
                  <p className="mt-3 text-base font-bold text-ink-900">Events could not be loaded</p>
                  <button type="button" className="btn-outline-blue mt-3" onClick={() => setResult(null)}>Try again</button>
                </div>
              ) : visible.length === 0 ? (
                <div className="event-empty">
                  <span><Icon name={events.length ? "search" : "calendar"} /></span>
                  <h2>{events.length ? "No matching events" : "No upcoming events yet"}</h2>
                  <p>{events.length ? "Try a different city or keyword." : "Organising a fest, workshop or talk? Invite students across campuses."}</p>
                  {events.length ? (
                    <button onClick={() => { setTrendingOnly(false); setOpenForAllOnly(false); setSearch(""); setCity(""); }}>Clear filters</button>
                  ) : <a href={ORGANIZER_FORM_URL} {...EXTERNAL_LINK_PROPS}>List your event <Icon name="arrow-up-right" /></a>}
                </div>
              ) : (
                <div className="event-grid">
                  {visible.map((event,index) => (
                    <EventCard key={event.id} event={event} priority={index===0} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
