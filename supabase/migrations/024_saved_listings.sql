-- =====================================================================
-- 024_saved_listings.sql
-- =====================================================================
-- Cross-device saved listings: one row per (student, opportunity).
--
-- NOT APPLIED to production yet. Until this migration is run, the app keeps
-- using browser-local saves only (the client treats a missing table as
-- "local only" and never shows an error for it).
--
-- Requires 001 (public.opportunities, auth.users).
-- SECURITY POSTURE:
--   * RLS enabled; a student can only read, add and remove their OWN rows.
--   * No anonymous access.
--   * Nothing here touches an existing table, policy, constraint or grant.

create table if not exists public.saved_listings (
  user_id uuid not null references auth.users (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

comment on table public.saved_listings is
  'Opportunities a signed-in student saved; synced across devices.';

create index if not exists saved_listings_user_created_idx
  on public.saved_listings (user_id, created_at desc);

alter table public.saved_listings enable row level security;

drop policy if exists "Users read their own saved listings" on public.saved_listings;
create policy "Users read their own saved listings"
  on public.saved_listings for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users add their own saved listings" on public.saved_listings;
create policy "Users add their own saved listings"
  on public.saved_listings for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users remove their own saved listings" on public.saved_listings;
create policy "Users remove their own saved listings"
  on public.saved_listings for delete to authenticated
  using (auth.uid() = user_id);

grant select, insert, delete on public.saved_listings to authenticated;
