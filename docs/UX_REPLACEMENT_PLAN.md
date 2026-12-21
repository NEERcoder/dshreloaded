# JAVLIN five-page UX replacement plan

Source of truth: the five approved 1440px desktop boards attached to the task
(Internships, Certifications, Competitions, Research, Circle). Only accessibility
changes are allowed on top of them.

## Audit (Phase 0)

- Working copy: `NEERcoder/dshreloaded` `main` @ `2ffcd34`. No partial
  redesign branch and no uncommitted previous-agent files existed on the remote;
  the cloud workspace started from an empty repository, so the previous agent's
  local-only edits (if any) were not available. Everything below was rebuilt on
  `main` with the existing data, filter, apply and connection logic preserved.
- Active app flow verified: `index.html` -> `src/main.tsx` -> `src/App.tsx` ->
  `RouteContent`; root-level `App.tsx`, `Navbar.tsx`, `DashboardPage.tsx` etc. are
  inactive duplicates and were not edited.
- Baseline on `main`: `npm run build` passes, `npm run typecheck` passes,
  `npm run test:ux` 6/6, `npm run security:check` 59/59.
- Active routes: `/opportunities/internships`, `/opportunities/certifications`,
  `/opportunities/competitions`, `/opportunities/research`, `/circle`.
  `/opportunities` (all) and `/hackathons` keep the existing browser untouched.

| Board | Status on main | Gap |
| --- | --- | --- |
| Internships | NOT STARTED (old JAVLIN 2.0 feed) | Old poster-panel card, duplicate inner heading, stacked FREE / LIMITED TIME badges, old light band, no Save button, no 4px accent bar, no blue stipend chip |
| Certifications | NOT STARTED | Old poster-tile card, no 16:10 logo area, no Mode / Cost facts, placeholder "Nothing selected yet..." rail, no dashed list card |
| Competitions | NOT STARTED | Old poster card, no 9:16 thumbnail row card, no Save, no dashed host row |
| Research | NOT STARTED | Old two-column poster card, no compact horizontal row with facts strip |
| Circle | PARTLY DONE | Profile + Mark cards and connection logic exist; no white search bar with Search button, no All/Suggested/Connected count chips, separate suggested rail instead of one unified grid, duplicate heading, horizontal overflow at narrower widths |

## Design brief

- Who: Delhi University / India students browsing internships, certifications,
  competitions, research openings and peers.
- Job: each listing page scans and filters one opportunity type in seconds;
  Circle finds and connects with peers.
- Mood: confident, nocturnal, precise.
- Direction: deep-navy product surface with white cards, electric-blue actions and
  sparse ignition-orange emphasis; Inter 400-800 throughout.
- Memorable moment: the count-first H1 in white with the number in orange above
  an outlined white-pill tab rail.

## Design-board -> active component mapping

| Board element | Active component |
| --- | --- |
| Shell, sidebar, header, tabs, H1 | `src/App.tsx` (`SectionShell`), `src/components/Navbar.tsx`, `src/components/HomeSidebar.tsx`, `src/components/SectionTabs.tsx` (scoped by `.jv-shell`) |
| Listing toolbar, chips, rail, grid, states | `src/pages/OpportunitySectionPage.tsx`, `src/components/opportunities/javlin/JavlinOpportunityBrowser.tsx` |
| Internship / Research / Competition / Certification cards | `src/components/opportunities/javlin/JavlinCards.tsx` |
| Location / Filters rails, keyword chips | `src/components/opportunities/javlin/JavlinRails.tsx` |
| Save bookmark toggle | `src/hooks/useSavedListings.ts` (localStorage, per browser) |
| Deadline pill | `JavlinDeadlinePill` in `src/components/opportunities/javlin/JavlinCards.tsx`, backed by `deadlinePillState` in `src/lib/deadline.ts` |
| Resume strip | `src/components/resume/ResumeEntryStrip.tsx` (restyled in `.jv-shell`) |
| Circle page | `src/pages/CirclePage.tsx` + existing profile/Mark/Connect components under `src/components/circle/` |
| Footer | `src/components/Footer.tsx` |
| Rebrand | active `src/`, `index.html`, `public/` |
| SEO | new `src/hooks/usePageMeta.ts`, `src/lib/seo.ts`, `src/lib/jsonLd.ts`, `index.html`, `public/sitemap.xml`, `public/robots.txt` |
| Scoped styles | `src/javlin-sections.css` (imported after `src/index.css`) |

## Data honesty notes

- No `logo_url` column exists; logo tiles use the listing image when present
  (object-fit contain) and otherwise deterministic initials on a hashed tint, as
  the board shows (`MARS`, `D`).
- No username field exists in `student_profiles`; Circle search placeholder omits
  "username".
- No server-side saved-listings table exists; Save uses `localStorage`
  (`javlin.savedListings.v1`) with try/catch and `aria-pressed`, reported in the
  final report.
- Suspect organisation spellings found in seed/live data (not edited here):
  "delloite" (`src/lib/localProvider.ts`).

## Progress log

- [x] Audit recorded; shared `jv-` scoped stylesheet and route/alias module.
- [x] Shared shell (white rail, navy 64px header + visible wordmark, H1, tab row).
- [x] Internships, Competitions, Research cards + rails + filters.
- [x] Certifications cards + Filters rail + dashed CTA.
- [x] Circle layout, search bar, count chips, unified grid, overflow fix.
- [x] Footer + rebrand finishes.
- [x] SEO per-route head, JSON-LD, sitemap/robots, aliases.
- [x] Unit tests (`scripts/ux-logic.test.ts`: deadline pill, count labels, Save toggle, route SEO/JSON-LD, sitemap/robots).
- [x] Browser verification at 1440/1280/1024/768/390/375.
- [x] Commit and push on branch `redesign/five-pages`.

## SEO notes

- `src/lib/seo.ts` holds `SITE_URL`, default metadata and per-route titles/descriptions;
  `src/lib/jsonLd.ts` builds Organization, WebSite and per-page WebPage JSON-LD;
  `src/hooks/usePageMeta.ts` applies title/description/canonical/OG/Twitter/theme-color
  and the page JSON-LD on route change (used by `PageShell`).
- Sitemap lists canonical public static routes only; robots disallows authenticated routes.
- Host in `SITE_URL`, sitemap, robots and `index.html` is `https://dusciencehub.in`
  (the existing production origin); change all four together if the domain moves.
- SPA limitation: per-route metadata is applied client-side. Build-time prerender was
  evaluated and deferred because it needs a hosting/build change; see
  `docs/WEBSITE_IMPROVEMENT_BACKLOG.md`.

## Remaining / resume notes

Tracked in the checklist above; updated after each verified step. Out of scope
and preserved untouched: Home, Events, Hackathons, Pulse, detail pages, auth,
admin, applications.
