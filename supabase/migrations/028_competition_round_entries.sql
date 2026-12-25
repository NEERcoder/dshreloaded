-- Round results belong to an entry (solo or roster), never to a public poster.
create table public.competition_round_entries (
  registration_id uuid not null references public.competition_registrations(id) on delete cascade,
  round_id text not null check (length(trim(round_id)) between 1 and 128),
  status text not null check (status in ('pending','registered','completed','qualified','not_selected')),
  primary key (registration_id, round_id)
);

alter table public.competition_round_entries enable row level security;
revoke all on public.competition_round_entries from public, anon, authenticated;
grant select, insert, update on public.competition_round_entries to authenticated;

-- Both subqueries also run with the requesting student's existing RLS.
create policy "Participants read their active entry" on public.competition_round_entries
for select to authenticated using (exists (
  select 1 from public.competition_registrations r
  where r.id = registration_id and r.status = 'registered'
    and (r.participant_user_id = (select auth.uid()) or exists (
      select 1 from public.competition_team_members m
      where m.team_id = r.team_id and m.user_id = (select auth.uid())
    ))
));

create policy "Admins read entries" on public.competition_round_entries
for select to authenticated using ((select public.is_admin()));
create policy "Admins record entries" on public.competition_round_entries
for insert to authenticated with check ((select public.is_admin()));
create policy "Admins revise entries" on public.competition_round_entries
for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
