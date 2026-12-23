# JAVLIN roadmap

Owner: Builder. Built from the README, `docs/WEBSITE_IMPROVEMENT_BACKLOG.md`
and `docs/PROPOSED_BACKEND_CHANGES.sql.md`; there are no open GitHub issues.
Migrations in `supabase/migrations/` are shipped in PRs and applied by a person
through the Supabase SQL editor — never by the roadmap routine.

## Shift log (newest first)

### 2026-12-23 — Milestone 2: Badge rollout follow-through (in review, branch `roadmap/m2-public-profile-badges`)
- Finished: `supabase/migrations/025_public_badges.sql` (security-definer RPCs
  `get_public_student_badges` and admin-only `get_badge_earned_counts`),
  `earnedBadgesForUser` + access calls in `src/lib/badges.ts` /
  `src/lib/badgesAccess.ts`, earned-badge chips on CIRCLE cards and a Badges
  section on the public profile (earned only), and "N students earned" per
  badge in the admin Badges list. Missing tables/RPCs show nothing extra.
- Next: Milestone 3 — remaining pages: honest states and shared tokens.

### 2026-12-22 — Milestone 1: Cross-device saved listings (PR #1, branch `roadmap/m1-saved-listings-sync`)
- Finished: `supabase/migrations/024_saved_listings.sql`, pure sync helpers in
  `src/lib/savedListings.ts`, Supabase access in `src/lib/savedListingsAccess.ts`,
  and `src/hooks/useSavedListings.ts` now merges local saves with the signed-in
  account's saves and writes toggles back to the server (falls back to
  localStorage when the table is missing or the user is signed out).
- Next: Milestone 2 — Badges rollout follow-through.

## Milestones

### M1 — Cross-device saved listings (done in this shift)
Saved listings follow the signed-in student across devices instead of living
only in one browser. Storage stays the immediate source of truth; the server
row is merged on sign-in and updated on every toggle.
- Migration `024_saved_listings.sql`: table, per-user RLS (select/insert/delete
  only own rows), cascade on user and opportunity deletion.
- `mergeSavedIds` / `unsyncedSavedIds` pure helpers with unit tests.
- Missing table degrades silently to today's localStorage behaviour.

### M2 — Badge rollout follow-through (done in this shift)
Earned badges now surface outside the owner's dashboard, without exposing raw
activity counts of other students.
- Migration `025_public_badges.sql` (apply after `023_badges.sql`):
  `get_public_student_badges(uuid[])` returns only (student, earned badge)
  pairs for public profiles (or the caller/an admin), and
  `get_badge_earned_counts()` is admin-only and returns per-badge totals.
- CIRCLE cards show up to two earned-badge chips plus "+N"; the public profile
  shows an earned-only Badges section; the admin Badges list shows
  "N students earned" per badge.
- Missing table/RPC renders nothing extra instead of an error.
- Assumption: public profile shows earned badges only (never locked ones), and
  its earned state uses the same four activity counts as the student dashboard.

### M3 — Remaining pages: honest states and shared tokens (next)
From `docs/WEBSITE_IMPROVEMENT_BACKLOG.md`:
- Audit Events, Hackathons and College Reviews for loading, empty, error and
  slow-network states with the same honesty rules as the five JAVLIN pages.
- Move those pages onto the `jv-` tokens in `src/javlin-sections.css`.
- One `h1` per page, logical heading order, alt text on meaningful images.

### M4 — Prerender public routes for crawlers
- Build-time prerender of the public static routes so social scrapers and
  non-JS crawlers see per-route title/description/OG from `src/lib/seo.ts`.
- Needs a hosting/build change; do not change the production host from this
  routine. Assumption: same Cloudflare Pages setup, static HTML first.

### M5 — Legacy cleanup
- Remove root-level inactive duplicates (`App.tsx`, `DashboardPage.tsx`, etc.)
  after confirming nothing references them.
- Replace old-brand assets (`public/DSH_*.png`) once push icons and manifest
  point at current files.
- Fix the three `package.json` scripts that reference missing files
  (`resume:check`, `application:check`, `sql:check`): either restore the scripts
  or remove the entries.
