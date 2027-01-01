import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Icon from "./Icon";
import PackIcon from "./ui/Icon";
import { Link, useLocation } from "../lib/router";
import { SECTION_TABS, activeSectionTab } from "../lib/sidebarNav";
import { getSectionCount } from "../lib/sectionSummary";
import { sectionHeadingParts, type CountedSectionId } from "../lib/sectionHeading";
import { useSectionSearchContext } from "../context/SectionSearchContext";
import ListCtaButton from "./ListCtaButton";

export default function SectionTabs() {
  const { path } = useLocation();
  const active = activeSectionTab(path);
  const activeIndex = Math.max(0, SECTION_TABS.findIndex((tab) => tab.id === active?.id));
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const counted = active && active.id !== "all" && active.id !== "circle" ? active.id : null;
  const [heading, setHeading] = useState<{section: CountedSectionId; count: number | null} | null>(null);

  useEffect(() => {
    if (!counted) return;
    let cancelled = false;
    void getSectionCount(counted).then(count => {
      if (!cancelled) setHeading({section: counted, count});
    }).catch(() => {
      if (!cancelled) setHeading(null);
    });
    return () => { cancelled = true; };
  }, [counted]);

  // The bar is pinned on phones, so publish its real height and let the shell
  // start its content exactly below it instead of guessing a fixed offset.
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const root = document.documentElement;
    const publish = () => {
      root.style.setProperty("--section-bar-h", `${bar.getBoundingClientRect().height}px`);
    };
    publish();
    if (typeof ResizeObserver === "undefined") return () => root.style.removeProperty("--section-bar-h");
    const observer = new ResizeObserver(publish);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--section-bar-h");
    };
  }, []);

  // Phones scroll the tab strip sideways; keep the active tab centred as the
  // person swipes between sections so the row never looks out of order.
  useEffect(() => {
    const strip = stripRef.current;
    const tab = tabRefs.current[activeIndex];
    if (!strip || !tab) return;
    if (strip.scrollWidth <= strip.clientWidth + 1) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    strip.scrollTo({
      left: tab.offsetLeft - (strip.clientWidth - tab.clientWidth) / 2,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [activeIndex]);

  const count = heading?.section === counted ? heading.count : undefined;
  const parts = active ? sectionHeadingParts(active.id, count) : { before: "Home", accent: null, after: "" };
  // One shared search for phones: it sits below the section heading and tabs,
  // pinned with them, and its placeholder/filtering follow the active section.
  const search = useSectionSearchContext();

  function moveFocus(event: KeyboardEvent<HTMLAnchorElement>, index: number) {
    const direction =
      event.key === "ArrowRight" ? 1 :
      event.key === "ArrowLeft" ? -1 :
      0;
    if (!direction) return;

    event.preventDefault();
    const nextIndex = (index + direction + SECTION_TABS.length) % SECTION_TABS.length;
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div ref={barRef} className="section-tabs-bar shrink-0 border-b border-surface-border">
      <div className="section-tabs">
        <div className="section-heading-row">
          <h1 className="section-tabs-heading" aria-live="polite">
            {parts.before}
            {parts.accent ? <span className="section-tabs-heading__accent">{parts.accent}</span> : null}
            {parts.after}
          </h1>
          <ListCtaButton className="list-cta-btn--phone" />
        </div>
        <nav aria-label="Browse sections" className="section-tabs-nav">
          <div ref={stripRef} className="section-tabs-strip">
            <span
              className="section-tab-indicator"
              aria-hidden="true"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {SECTION_TABS.map((tab, index) => {
              const isActive = active?.id === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  ref={(element) => { tabRefs.current[index] = element; }}
                  aria-label={tab.label}
                  aria-current={isActive ? "page" : undefined}
                  title={tab.label}
                  onKeyDown={(event) => moveFocus(event, index)}
                  className={`section-tab ${isActive ? "is-active" : ""}`}
                >
                  {tab.pack ? (
                    <PackIcon
                      name={tab.pack}
                      filled={isActive}
                      size={20}
                      className="section-tab__icon shrink-0"
                    />
                  ) : (
                    <Icon name={tab.icon} className="section-tab__icon h-5 w-5 shrink-0" strokeWidth={2} />
                  )}
                  <span className="section-tab__label">{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
        {search && active ? (
          <form
            className="section-search"
            role="search"
            onSubmit={(event) => {event.preventDefault(); event.currentTarget.querySelector("input")?.blur();}}
          >
            <label className="sr-only" htmlFor="section-search-input">
              {path==="/" ? "Search all of JAVLIN" : "Search " + (parts.before || "this section")}
            </label>
            <PackIcon name="search" size={20} className="section-search__icon" aria-hidden="true" />
            <input
              id="section-search-input"
              type="search"
              inputMode="search"
              autoComplete="off"
              placeholder={search.placeholder ?? (path === "/" ? "Search all of JAVLIN" : "Search " + active.label.toLowerCase())}
              value={search.term}
              onChange={(event) => search.setTerm(event.target.value)}
            />
            {search.term ? (
              <button
                type="button"
                className="section-search__clear"
                data-hint="" aria-label="Clear search"
                onClick={() => search.setTerm("")}
              >
                <Icon name="close" className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </form>
        ) : null}
      </div>
    </div>
  );
}
