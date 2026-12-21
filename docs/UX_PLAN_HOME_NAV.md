# Home and section navigation refinement

## Discovery

- The active route flow is `src/main.tsx` → `src/App.tsx` → `RouteContent`. `SectionShell` already keeps the desktop navbar and sidebar mounted while section routes change. The router's `Link` uses the existing SPA navigation, and `PageTransition` scrolls to the top after route changes.
- The legacy `Hero`/`CategorySelector` pair is not imported by the active `App.tsx` route chain; it was left untouched.
- Home currently renders a seven-item opportunity row inside `HomeOverview`; section pages render a separate eight-item `SectionTabs` row from `SectionShell` or `PageShell`. The two rows have different destinations and visuals. The shared row will become the sole seven-item navigation for `/`, internships, certifications, competitions, research, events, and Circle, and will live in the persistent shell above route content.
- The secondary controls on section pages are functional filters, not duplicate section navigation. Keep the opportunity featured/stream/keyword filters, Events' Trending/Open for all/search/location controls, and Circle's directory search and filters. No filter or listing behavior is being removed.
- Events has an existing `/events` page and `getPublishedEvents()` reader. It reads published rows from the `events` table, but the repository states migration 017 has not been applied in the current project; the reader reports the feed unavailable rather than inventing events. Its heading count will therefore fall back to “Events” when that read is unavailable.
- Opportunity pages use `getOpportunities(category)`, which returns published listings with expired deadlines removed; a missing deadline is treated as open. Competitions additionally exclude hackathons using the existing `isNotHackathonListing` predicate. Counts will use read-only exact-count queries with that same published/deadline filter where supported, falling back to the existing feed reader when client-side filtering or the older deadline schema requires it. Read errors will produce the section-name fallback rather than a misleading zero.
- Circle already has a public student-directory reader. Home currently takes the first six alphabetical public profiles (excluding the viewer) from that directory. The refinement will fetch a pool of 24, shuffle it client-side, and display up to six real profiles while preserving existing connection actions and status handling.
- Existing `/pulse`, `/hackathons`, detail, authentication, profile, and admin routes must retain their current shell, theme, and access behavior; they are not added to the seven-tab row.

## Implementation plan

1. Replace both active navigation rows with one persistent, equal-width seven-tab row. Add the selected-section heading above it, move the row into the shared shell's content column so its edges align with the content below, and retain SPA links, keyboard access, focus visibility, and reduced-motion behavior.
2. Load opportunity/event counts through existing read-only readers once per cache interval. Format milestone labels from a single threshold constant; keep section-name fallbacks for loading, zero, and errors.
3. Keep the existing functional filter/search controls and listing content. Remove only the competing navigation rows and ensure the shared row is absent from non-root/detail routes.
4. Shuffle up to 24 public student candidates and display up to six, with compact cards and a distinct visual state for a pending outgoing connection.
5. Add focused formatter tests and validate typecheck, build, and the affected responsive routes. No database changes or data writes.
