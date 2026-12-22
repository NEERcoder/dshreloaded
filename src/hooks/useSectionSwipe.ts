import { useEffect } from "react";
import { useLocation } from "../lib/router";
import { adjacentSectionHref, swipeDirection } from "../lib/sectionSwipe";

const PHONE_MAX_WIDTH = 767;

/** Anything the person can drag sideways themselves, type into or tap. */
function insideOwnedGesture(target: EventTarget | null): boolean {
  let element = target instanceof Element ? target : null;
  while (element && element !== document.body) {
    if (element.matches("input, textarea, select, [contenteditable='true'], [data-swipe-ignore]")) return true;
    const overflowX = window.getComputedStyle(element).overflowX;
    if ((overflowX === "auto" || overflowX === "scroll") && element.scrollWidth > element.clientWidth + 8) return true;
    element = element.parentElement;
  }
  return false;
}

/** Phones: swiping the page left/right hops to the neighbouring section tab. */
export function useSectionSwipe() {
  const { path, navigate } = useLocation();

  useEffect(() => {
    if (window.innerWidth > PHONE_MAX_WIDTH) return;
    let start: { x: number; y: number; at: number; id: number } | null = null;

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        start = null;
        return;
      }
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY, at: Date.now(), id: touch.identifier };
    };

    const onEnd = (event: TouchEvent) => {
      if (!start) return;
      const origin = start;
      start = null;
      const touch = Array.from(event.changedTouches).find((item) => item.identifier === origin.id);
      if (!touch) return;
      const direction = swipeDirection(touch.clientX - origin.x, touch.clientY - origin.y, Date.now() - origin.at);
      if (!direction || insideOwnedGesture(event.target)) return;
      const href = adjacentSectionHref(path, direction);
      if (href && href !== path) navigate(href);
    };

    const onCancel = () => {
      start = null;
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [path, navigate]);
}
