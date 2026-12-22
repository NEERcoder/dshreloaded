-- =====================================================================
-- 023_badges.sql
-- =====================================================================
-- Student badges: admin-defined milestones earned from activity counts
-- (competitions entered, accepted connections, internship applications
-- submitted, student records added).
--
-- Only the definitions live here. Whether a student has earned a badge is
-- derived live in the client from the student's own rows, so a badge never
-- goes stale when a registration or application is removed.
--
-- NOT APPLIED to production yet. Until this migration is run, both the
-- dashboard "Badges" tab and the admin "Badges" panel report that badges are
-- not enabled instead of pretending they are empty.
--
-- Requires 001 (public.set_updated_at(), public.is_admin()).
-- SECURITY POSTURE (mirrors 009_pulse_posts.sql):
--   * RLS enabled. Only public.admin_users members write.
--   * Signed-in and anonymous readers see active rows only; inactive badges
--     never leave the database for a student.
--   * Nothing here touches an existing table, policy, constraint or grant.

create table if not exists public.badges (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text not null default '' check (char_length(description) <= 320),
  image_url text check (image_url is null or image_url ~ '^https?://'),
  criteria_metric text not null check (criteria_metric in (
    'competitions',
    'connections',
    'internships_applied',
    'records'
  )),
  criteria_threshold integer not null check (criteria_threshold between 1 and 100000),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.badges is
  'Admin-defined student badges. Earned status is computed live from the student''s activity counts.';
comment on column public.badges.criteria_metric is
  'Which activity count decides the badge: competitions entered, connections, internship applications submitted, or student records added.';
comment on column public.badges.criteria_threshold is
  'Count at or above which the badge is earned.';

create index if not exists badges_active_sort_idx
  on public.badges (active, sort_order asc, created_at asc);

drop trigger if exists badges_set_updated_at on public.badges;
create trigger badges_set_updated_at before update on public.badges
  for each row execute function public.set_updated_at();

alter table public.badges enable row level security;

drop policy if exists "Public can read active badges" on public.badges;
create policy "Public can read active badges"
  on public.badges for select to anon, authenticated
  using (active = true);

drop policy if exists "Admins manage badges" on public.badges;
create policy "Admins manage badges"
  on public.badges for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.badges to anon, authenticated;
grant insert, update, delete on public.badges to authenticated;

-- ---------------------------------------------------------------------------
-- Badge artwork: admin-uploaded, publicly readable (same shape as 009)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
  values ('badge-images', 'badge-images', true)
  on conflict (id) do nothing;

drop policy if exists "Admins can upload badge images" on storage.objects;
create policy "Admins can upload badge images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'badge-images' and public.is_admin());

drop policy if exists "Admins can update badge images" on storage.objects;
create policy "Admins can update badge images"
  on storage.objects for update to authenticated
  using (bucket_id = 'badge-images' and public.is_admin());

drop policy if exists "Admins can delete badge images" on storage.objects;
create policy "Admins can delete badge images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'badge-images' and public.is_admin());

drop policy if exists "Public can view badge images" on storage.objects;
create policy "Public can view badge images"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'badge-images');
