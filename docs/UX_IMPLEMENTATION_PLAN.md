# JAVLIN UX implementation plan

## Phase 1 confirmed

- Active entry: `src/main.tsx` → `src/App.tsx` → `RouteContent(path)`.
- Trending comes from `getFeaturedOpportunities()` and opportunity previews use category queries.
- Both queries can return the same `opportunities.id`; the two feeds are independent and need stable-ID deduplication.
- Compensation is stored in `opportunities.stipend` as display text. The migration also provides `stipend_amount_monthly`, but it is not mapped in `OpportunityRecord`; no period field is required for free-text compensation.
- Prize cash is a separate numeric `prize_amount` field and should remain separate from compensation.
- No clear `MARS COSMETICS`, `DELLOITE`, or `Deloitte` employer data was found in repository text. The strings from the audit could not be verified against live data.
- The left sidebar currently also renders a Pulse News panel, duplicating content with Pulse previews and the Pulse page.

## Files to edit

- `src/lib/formatCompensation.ts` — new shared compensation formatter.
- `src/lib/opportunityDedupe.ts` — new stable-ID dedupe helpers.
- `src/lib/opportunityFacts.ts` — use formatted compensation values.
- `src/components/home/CompactOpportunityCard.tsx` — shared card facts and fallback.
- `src/components/opportunities/OpportunityCard.tsx` — accessible card anatomy.
- `src/components/opportunities/ListingCards.tsx` — consistent compensation and card structure.
- `src/components/opportunities/OpportunityBrowser.tsx` — scoped search, clear control, active scope feedback.
- `src/components/FeaturedOpportunityTicker.tsx` — carousel integration and labels.
- `src/components/HomeSidebar.tsx` — remove duplicated Pulse News block.
- `src/lib/sidebarNav.ts` — add primary Research/Pulse destinations and account access.
- `src/components/Navbar.tsx`, `AccountMenu.tsx`, `MobileMenu.tsx` — focus and compact navigation fixes.
- `src/index.css` — retained global accessibility primitives and type scale.

## Issues intentionally left alone

- Database records and names are not rewritten.
- Authentication, routes, Supabase queries, and application business logic are unchanged.
- No backend migration or SQL is needed for the discovered frontend issues.
