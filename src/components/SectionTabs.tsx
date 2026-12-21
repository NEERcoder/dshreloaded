import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Icon from "./Icon";
import { Link, useLocation } from "../lib/router";
import { SECTION_TABS, activeSectionTab } from "../lib/sidebarNav";
import { getSectionCounts } from "../lib/sectionSummary";
import { sectionHeadingParts, type SectionCounts } from "../lib/sectionHeading";

export default function SectionTabs() {
  const { path } = useLocation();
  const active = activeSectionTab(path);
  const activeIndex = Math.max(0, SECTION_TABS.findIndex((tab) => tab.id === active?.id));
  const tabRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [counts, setCounts] = useState<SectionCounts | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getSectionCounts()
      .then((nextCounts) => {
        if (!cancelled) setCounts(nextCounts);
      })
      .catch((error) => {
        console.error("Could not load section heading counts.", error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const count = active && active.id !== "all" && active.id !== "circle"
    ? counts?.[active.id]
    : undefined;
  const parts = active ? sectionHeadingParts(active.id, count) : { before: "Home", accent: null, after: "" };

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
    <div className="section-tabs-bar shrink-0 border-b border-surface-border">
      <div className="section-tabs">
        <h1 className="section-tabs-heading" aria-live="polite">
          {parts.before}
          {parts.accent ? <span className="section-tabs-heading__accent">{parts.accent}</span> : null}
          {parts.after}
        </h1>
        <nav aria-label="Browse sections">
          <div className="section-tabs-strip">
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
                  <Icon name={tab.icon} className="section-tab__icon h-4 w-4 shrink-0" />
                  <span className="section-tab__label">{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
