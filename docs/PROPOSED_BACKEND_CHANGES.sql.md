# Proposed backend changes (NOT executed)

These proposals come from the JAVLIN five-page UI task. Nothing in this file was
run: no SQL was executed, no migration or RLS policy was applied, and no
Supabase or Cloudflare resource was changed. Review and run through the normal
migration process if a product decision needs them.

## 1. Cross-device saved listings

Today "Save" is browser-local (`src/lib/savedListings.ts`, key
`javlin.savedListings.v1`) because the schema has no saved-listings table.

```sql
-- Proposed only.
create table if not exists public.saved_listings (
  user_id uuid not null references auth.users(id) on delete cascade,
  opportunity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, opportunity_id)
);

alter table public.saved_listings enable row level security;

create policy "Users read their own saved listings"
  on public.saved_listings for select
  using (auth.uid() = user_id);

create policy "Users add their own saved listings"
  on public.saved_listings for insert
  with check (auth.uid() = user_id);

create policy "Users remove their own saved listings"
  on public.saved_listings for delete
  using (auth.uid() = user_id);
```

If `opportunity_id` references a specific opportunities table, add
`references public.<opportunities_table>(id) on delete cascade` after
confirming the table name and primary key type.

## 2. Nothing else required for the five pages

The redesigned pages reuse the existing opportunity, certification and Circle
queries. Where data is absent the UI shows an honest empty state or
"Not stated" rather than a fabricated value, so no new columns or functions are
needed for this UI change.
