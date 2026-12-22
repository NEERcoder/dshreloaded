# Icon pack + Mark→Profile plan (working doc)

## Audit findings (start of task)
- Branch `main`, remote `origin https://github.com/NEERcoder/dshreloaded.git`. Dirty tree: `scripts/ux-logic.test.ts`, `src/App.tsx` (previous run's edits, kept).
- MARK feature lives in: `src/pages/MarkPage.tsx` (route `/mark`, App.tsx:87), sidebar item (`src/lib/sidebarNav.ts:32`), footer link (`src/components/Footer.tsx:10`), Circle page "Mark" card + "Open MARK" link (`src/components/circle/CircleYourProfile.tsx`), dashboard summary card (`src/pages/DashboardPage.tsx:1001-1030`), categories entry (`src/lib/categories.ts:65-67`), dead component `src/components/home/MarkPreview.tsx` (not imported anywhere).
- Profile pages: `src/pages/StudentProfilePage.tsx` (public/self view at `/circle/:id`, already shows overview + skills/experience + record list), `src/pages/DashboardPage.tsx` (edit profile).
- Tier/ranking: `src/lib/markTier.ts` (`resolveTier`), used by MarkPage + CircleYourProfile.
- No `/mark` in `public/sitemap.xml`, no Mark entries in SEO helpers, notification copy, AccountMenu, MobileMenu, SectionTabs.
- Icons today: `src/components/Icon.tsx` (24px stroke set, 1.8 stroke) + `src/components/FeatureIcon.tsx` (colourful PNG artwork in `/public/categories/`).

## Part A — Mark → Profile
- [x] Extract MarkPage record management into `src/components/profile/ProfileRecordManager.tsx` (competition record, my records add/edit/delete + form, tier card, record stats). All Supabase calls reused unchanged.
- [x] `/mark` route → `MarkRedirect`: signed-in → `/circle/<uid>` (replace history); signed-out → `/login`. No loop.
- [x] Delete `MarkPage.tsx`, `MarkPreview.tsx`.
- [x] StudentProfilePage (self view): renders ProfileRecordManager under its records section ("Achievements"); copy updated ("in MARK" removed).
- [x] CircleYourProfile: one merged profile card (profile info + completion + records rows + adders); Mark card and "Open MARK" removed.
- [x] sidebarNav Mark item removed; footer MARK link removed; categories "mark" entry removed; dashboard card links to own profile.

## Part B — JAVLIN icon pack
- [x] Pack installed at `src/components/ui/Icon.tsx` (19 icons × outline/filled, 24px, 2px stroke, round caps, currentColor, `filled` prop).
- [x] Mapping (desktop + mobile): sidebar/drawer internships, certifications, competitions, research, circle, pulse (+ dashboard button); tab row internships/certifications/competitions/research/events/circle ("All" keeps grid icon); header search + bell + profile; AccountMenu profile/resume/applications/settings/dashboard; profile/Circle skills/experience/achievements/ranking/college; MobileSectionBar icons-only with aria-labels.
- [x] Home, All(grid), Saved, close, arrows, chevrons, plus, check, pen, trash, loader, etc. keep the existing `src/components/Icon.tsx` set (strokeWidth raised to 2 to match the pack). Unmapped list in final report.
- [x] State rule: outline idle / filled active (sidebar item, active tab, current mobile tab). FeatureIcon PNGs removed from nav surfaces.

## Verification status
- [x] `npm run test:ux` 18/18, `npm run typecheck`, `npm run build`, `npm run security:check` (59 checks), `git diff --check`.
- [ ] Built-in browser check at 390px: unresolved — tool crashes internally (`_pw_impl_instance_`); page loads interactive with no page errors. Rendered manually with browser pane at 390px and 1280px (Home, Circle); bottom-bar labels truncate at 390px.
