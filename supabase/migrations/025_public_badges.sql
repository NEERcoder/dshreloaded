-- =====================================================================
-- 025_public_badges.sql
-- =====================================================================
-- Public earned badges + admin earned counts for the badges feature.
--
-- NOT APPLIED to production yet. Apply AFTER 023_badges.sql (defines
-- public.badges). Until applied, the app shows no badges on CIRCLE cards or
-- public profiles and no earned counts in the admin Badges panel; the badges
-- table itself is unaffected.
--
-- WHY RPCs: a student's badge counts come from rows RLS keeps private
-- (other students' registrations, connections, applications, records). These
-- SECURITY DEFINER functions return ONLY (student, earned badge) pairs — never
-- a raw count — and only for public profiles (or the caller / an admin).
-- The admin function returns only per-badge totals and re-checks is_admin().
--
-- SECURITY POSTURE:
--   * Both functions pin search_path.
--   * Execute is revoked from PUBLIC and granted only to the roles listed.
--   * Nothing here touches an existing table, policy, constraint or grant.

create or replace function public.get_public_student_badges(p_user_ids uuid[])
returns table (student_id uuid, badge_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  with visible as (
    select u.user_id
    from unnest((coalesce(p_user_ids, '{}'::uuid[]))[1:200]) as u(user_id)
    where u.user_id is not null
      and (
        u.user_id = auth.uid()
        or public.is_admin()
        or exists (
          select 1 from public.profiles pr
          where pr.user_id = u.user_id and pr.is_public = true
        )
      )
  ),
  counts as (
    select
      v.user_id,
      coalesce((
        select count(distinct r.competition_id)::integer
        from public.competition_registrations r
        where r.participant_user_id = v.user_id and r.status = 'registered'
      ), 0) as competitions,
      coalesce((
        select count(*)::integer
        from public.student_connections c
        where c.status = 'accepted'
          and (c.requester_user_id = v.user_id or c.recipient_user_id = v.user_id)
      ), 0) as connections,
      coalesce((
        select count(*)::integer
        from public.internship_applications a
        where a.student_id = v.user_id
      ), 0) as internships_applied,
      coalesce((
        select count(*)::integer
        from public.student_records rec
        where rec.user_id = v.user_id
      ), 0) as records
    from visible v
  )
  select c.user_id, b.id
  from counts c
  join public.badges b on b.active = true
  where case b.criteria_metric
    when 'competitions' then c.competitions >= b.criteria_threshold
    when 'connections' then c.connections >= b.criteria_threshold
    when 'internships_applied' then c.internships_applied >= b.criteria_threshold
    when 'records' then c.records >= b.criteria_threshold
    else false
  end;
$$;

revoke all on function public.get_public_student_badges(uuid[]) from public;
grant execute on function public.get_public_student_badges(uuid[]) to anon, authenticated;

create or replace function public.get_badge_earned_counts()
returns table (badge_id uuid, earned_count integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  with users as (
    select r.participant_user_id as user_id
      from public.competition_registrations r where r.status = 'registered'
    union
    select c.requester_user_id from public.student_connections c where c.status = 'accepted'
    union
    select c.recipient_user_id from public.student_connections c where c.status = 'accepted'
    union
    select a.student_id from public.internship_applications a
    union
    select rec.user_id from public.student_records rec
  ),
  counts as (
    select
      u.user_id,
      coalesce((
        select count(distinct r.competition_id)::integer
        from public.competition_registrations r
        where r.participant_user_id = u.user_id and r.status = 'registered'
      ), 0) as competitions,
      coalesce((
        select count(*)::integer
        from public.student_connections c
        where c.status = 'accepted'
          and (c.requester_user_id = u.user_id or c.recipient_user_id = u.user_id)
      ), 0) as connections,
      coalesce((
        select count(*)::integer
        from public.internship_applications a
        where a.student_id = u.user_id
      ), 0) as internships_applied,
      coalesce((
        select count(*)::integer
        from public.student_records rec
        where rec.user_id = u.user_id
      ), 0) as records
    from users u
  )
  select b.id, count(*)::integer
  from public.badges b
  join counts c on case b.criteria_metric
    when 'competitions' then c.competitions >= b.criteria_threshold
    when 'connections' then c.connections >= b.criteria_threshold
    when 'internships_applied' then c.internships_applied >= b.criteria_threshold
    when 'records' then c.records >= b.criteria_threshold
    else false
  end
  group by b.id;
end;
$$;

revoke all on function public.get_badge_earned_counts() from public;
grant execute on function public.get_badge_earned_counts() to authenticated;
