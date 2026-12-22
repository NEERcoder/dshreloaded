import { SECTION_TABS, activeSectionTab } from "./sidebarNav.ts";

export type SectionSwipeDirection = "prev" | "next";

/** A horizontal phone swipe: fast enough, long enough, and clearly sideways. */
export function swipeDirection(dx: number, dy: number, elapsedMs: number): SectionSwipeDirection | null {
  if (elapsedMs > 700) return null;
  if (Math.abs(dx) < 64) return null;
  if (Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? "next" : "prev";
}

/** The adjacent section tab for a swipe, or null at either end of the row. */
export function adjacentSectionHref(path: string, direction: SectionSwipeDirection): string | null {
  const active = activeSectionTab(path);
  if (!active) return null;
  const index = SECTION_TABS.findIndex((tab) => tab.id === active.id);
  if (index < 0) return null;
  const next = SECTION_TABS[index + (direction === "next" ? 1 : -1)];
  return next ? next.href : null;
}
