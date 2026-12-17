import Icon from "./Icon";
import FeatureIcon from "./FeatureIcon";
import { Link, useLocation } from "../lib/router";
import { SIDEBAR_NAV, SIDEBAR_DASHBOARD, type SidebarNavItem } from "../lib/sidebarNav";

/**
 * The account rail beside the homepage on large screens. Its width and fixed
 * position are unchanged by design; the contents live in SidebarContent, which
 * the mobile drawer renders too, so desktop and mobile can never drift.
 *
 * `--rail-w` is the one width the navbar's left segment, the tab row and the
 * content row also read, so the rail cannot fall out of step with the chrome
 * beside it.
 *
 * `--rail-top` is the navbar's own height, on the homepage and on the section
 * pages alike: the rail stays exactly where it is however the page is switched.
 * What sits beside it — the tab band — ends lower down, and sticky content
 * inside the page clears that with `--chrome-bottom` instead.
 *
 * The rail keeps the homepage's white surface on every page. It is not part of
 * the section pages' navy scope, which is applied to `main` alone.
 */
export default function HomeSidebar() {
  return (
    <aside
      aria-label="JAVLIN sections"
      className="home-rail hidden w-[var(--rail-w)] shrink-0 lg:fixed lg:bottom-0 lg:left-0 lg:top-[var(--rail-top,5rem)] lg:z-30 lg:flex lg:flex-col lg:gap-2 lg:overflow-hidden lg:rounded-r-2xl lg:p-3"
    >
      <SidebarContent />
    </aside>
  );
}
/**
 * Primary nav, then the Pulse News panel which takes the remaining flexible
 * height and scrolls on its own, then Dashboard pinned to the bottom. Renders
 * as a fragment so the parent flex column (rail or drawer) lays it out.
 * `onNavigate` lets the drawer close itself after a destination is chosen.
 */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { path } = useLocation();

  const isActive = (item: SidebarNavItem) =>
    item.href != null &&
    (item.exact ? path === item.href : path === item.href || path.startsWith(item.href + "/"));

  const itemClass = (item: SidebarNavItem) =>
    `relative flex min-h-[40px] items-center gap-3 rounded-xl px-3 py-1.5 text-[13px] leading-snug transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
      isActive(item)
        ? "bg-brand-blue-soft font-extrabold text-brand-navy"
        : "font-bold text-ink-700 hover:bg-brand-blue-soft/60 hover:text-brand-navy"
    }`;

  /**
   * The rail glyph. Supplied artwork is full-colour raster, so it keeps its own
   * colours in both states and the active cue comes from the background, the
   * left bar and the label weight — never from a `currentColor` change.
   */
  const itemGlyph = (item: SidebarNavItem) =>
    item.feature ? (
      <FeatureIcon name={item.feature} className="h-4 w-4 shrink-0" />
    ) : (
      <Icon name={item.icon} className="h-4 w-4 shrink-0" />
    );

  const activeBar = (
    <span
      aria-hidden="true"
      className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-blue"
    />
  );

  return (
    <>
      <nav aria-label="Homepage sections" className="shrink-0">
        <ul className="flex flex-col gap-1">
          {SIDEBAR_NAV.map((item) => (
            <li key={item.label}>
              {item.disabled ? (
                <span
                  aria-disabled="true"
                  title="Coming soon"
                  className="flex min-h-[40px] cursor-not-allowed select-none items-center gap-3 rounded-xl px-3 text-[13px] font-bold leading-none text-brand-navy/40"
                >
                  {itemGlyph(item)}
                  <span className="min-w-0">{item.label}</span>
                  <span className="ml-auto rounded-full bg-surface-soft px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-ink-500">
                    Soon
                  </span>
                </span>
              ) : (
                <Link href={item.href!} onClick={onNavigate} className={itemClass(item)}>
                  {isActive(item) && activeBar}
                  {itemGlyph(item)}
                  <span className="min-w-0">{item.label}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto shrink-0 border-t border-surface-border pt-2">
        <Link
          href={SIDEBAR_DASHBOARD.href!}
          onClick={onNavigate}
          className="group flex min-h-[44px] items-center gap-3 rounded-xl bg-brand-blue px-3 py-2 text-[13px] font-extrabold leading-snug text-white shadow-soft transition-colors duration-200 hover:bg-brand-blue-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
        >
          {/* The Dashboard button keeps its solid-blue CTA surface, so the
              blue-dominant artwork sits in a 16px white well — same box as every
              other rail glyph, so nothing shifts, but the icon keeps contrast. */}
          {SIDEBAR_DASHBOARD.feature ? (
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-white">
              <FeatureIcon name={SIDEBAR_DASHBOARD.feature} className="h-4 w-4" />
            </span>
          ) : (
            <Icon name={SIDEBAR_DASHBOARD.icon} className="h-4 w-4 shrink-0" />
          )}
          <span className="min-w-0 flex-1">{SIDEBAR_DASHBOARD.label}</span>
          <Icon
            name="arrow"
            className="h-4 w-4 shrink-0 -rotate-45 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </Link>
      </div>
    </>
  );
}
