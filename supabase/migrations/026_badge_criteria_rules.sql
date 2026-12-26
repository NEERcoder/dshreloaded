-- =====================================================================
-- 026_badge_criteria_rules.sql
-- =====================================================================
-- Flexible badge criteria: one or more conditions, combined with ALL or ANY.
--
-- NOT APPLIED to production yet. Apply AFTER 023_badges.sql and
-- 025_public_badges.sql (and 019_student_skills_and_experience.sql,
-- 024_saved_listings.sql for the new activity counts).
--
-- Adds two columns to public.badges:
--   criteria_rules jsonb  - array of {"metric": text, "threshold": int}
--   criteria_mode  text   - 'all' (every condition) or 'any' (at least one)
--
-- Existing rows keep working: when criteria_rules is empty/null the two
-- legacy columns (criteria_metric, criteria_threshold) are used as one rule.
-- The legacy columns stay in place and are filled by the app for old RPCs.
--
-- SECURITY POSTURE: only the two new nullable/defaulted columns and the two
-- existing SECURITY DEFINER read functions (same revokes/grants as 025) are
-- touched. No existing table, policy, constraint or grant is changed.

alter table public.badges
  add column if not exists criteria_rules jsonb not null default '[]'::jsonb,
  add column if not exists criteria_mode text not null default 'all';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'badges_criteria_mode_check'
  ) then
    alter table public.badges
      add constraint badges_criteria_mode_check check (criteria_mode in ('all', 'any'));
  end if;
end;
$$;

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
      coalesce((select count(distinct r.competition_id)::integer from public.competition_registrations r where r.participant_user_id = v.user_id and r.status = 'registered'), 0) as competitions,
      coalesce((select count(*)::integer from public.student_connections c where c.status = 'accepted' and (c.requester_user_id = v.user_id or c.recipient_user_id = v.user_id)), 0) as connections,
      coalesce((select count(*)::integer from public.internship_applications a where a.student_id = v.user_id), 0) as internships_applied,
      coalesce((select count(*)::integer from public.student_records rec where rec.user_id = v.user_id), 0) as records,
      coalesce((select count(*)::integer from public.student_skills s where s.user_id = v.user_id), 0) as skills,
      coalesce((select count(*)::integer from public.student_experience e where e.user_id = v.user_id), 0) as experience,
      coalesce((select count(*)::integer from public.student_records rec where rec.user_id = v.user_id and rec.category in ('achievement', 'certification')), 0) as achievements,
      coalesce((select count(*)::integer from public.competition_team_members tm where tm.user_id = v.user_id), 0) as teams,
      coalesce((select count(*)::integer from public.saved_listings sl where sl.user_id = v.user_id), 0) as saved
    from visible v
  ),
  rules as (
    select
      b.id,
      b.active,
      case
        when jsonb_typeof(b.criteria_rules) = 'array' and jsonb_array_length(b.criteria_rules) > 0
          then b.criteria_rules
        else jsonb_build_array(jsonb_build_object('metric', b.criteria_metric, 'threshold', b.criteria_threshold))
      end as items,
      case when b.criteria_mode = 'any' then 'any' else 'all' end as mode
    from public.badges b
  ),
  evaluated as (
    select
      c.user_id,
      r.id as badge_id,
      r.items,
      r.mode,
      (
        select count(*)::integer
        from jsonb_array_elements(r.items) as elem
        where case elem->>'metric'
          when 'competitions' then c.competitions >= coalesce((elem->>'threshold')::integer, 1)
          when 'connections' then c.connections >= coalesce((elem->>'threshold')::integer, 1)
          when 'internships_applied' then c.internships_applied >= coalesce((elem->>'threshold')::integer, 1)
          when 'records' then c.records >= coalesce((elem->>'threshold')::integer, 1)
          when 'skills' then c.skills >= coalesce((elem->>'threshold')::integer, 1)
          when 'experience' then c.experience >= coalesce((elem->>'threshold')::integer, 1)
          when 'achievements' then c.achievements >= coalesce((elem->>'threshold')::integer, 1)
          when 'teams' then c.teams >= coalesce((elem->>'threshold')::integer, 1)
          when 'saved' then c.saved >= coalesce((elem->>'threshold')::integer, 1)
          else false
        end
      ) as met,
      jsonb_array_length(r.items) as total
    from counts c
    cross join rules r
    where r.active = true
  )
  select e.user_id as student_id, e.badge_id
  from evaluated e
  where (e.mode = 'all' and e.met = e.total) or (e.mode = 'any' and e.met > 0);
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
    select r.participant_user_id as user_id from public.competition_registrations r where r.status = 'registered'
    union
    select c.requester_user_id from public.student_connections c where c.status = 'accepted'
    union
    select c.recipient_user_id from public.student_connections c where c.status = 'accepted'
    union
    select a.student_id from public.internship_applications a
    union
    select rec.user_id from public.student_records rec
    union
    select s.user_id from public.student_skills s
    union
    select e.user_id from public.student_experience e
    union
    select tm.user_id from public.competition_team_members tm
    union
    select sl.user_id from public.saved_listings sl
  ),
  counts as (
    select
      u.user_id,
      coalesce((select count(distinct r.competition_id)::integer from public.competition_registrations r where r.participant_user_id = u.user_id and r.status = 'registered'), 0) as competitions,
      coalesce((select count(*)::integer from public.student_connections c where c.status = 'accepted' and (c.requester_user_id = u.user_id or c.recipient_user_id = u.user_id)), 0) as connections,
      coalesce((select count(*)::integer from public.internship_applications a where a.student_id = u.user_id), 0) as internships_applied,
      coalesce((select count(*)::integer from public.student_records rec where rec.user_id = u.user_id), 0) as records,
      coalesce((select count(*)::integer from public.student_skills s where s.user_id = u.user_id), 0) as skills,
      coalesce((select count(*)::integer from public.student_experience e where e.user_id = u.user_id), 0) as experience,
      coalesce((select count(*)::integer from public.student_records rec where rec.user_id = u.user_id and rec.category in ('achievement', 'certification')), 0) as achievements,
      coalesce((select count(*)::integer from public.competition_team_members tm where tm.user_id = u.user_id), 0) as teams,
      coalesce((select count(*)::integer from public.saved_listings sl where sl.user_id = u.user_id), 0) as saved
    from users u
  ),
  rules as (
    select
      b.id,
      b.active,
      case
        when jsonb_typeof(b.criteria_rules) = 'array' and jsonb_array_length(b.criteria_rules) > 0
          then b.criteria_rules
        else jsonb_build_array(jsonb_build_object('metric', b.criteria_metric, 'threshold', b.criteria_threshold))
      end as items,
      case when b.criteria_mode = 'any' then 'any' else 'all' end as mode
    from public.badges b
  ),
  evaluated as (
    select
      c.user_id,
      r.id as badge_id,
      r.mode,
      (
        select count(*)::integer
        from jsonb_array_elements(r.items) as elem
        where case elem->>'metric'
          when 'competitions' then c.competitions >= coalesce((elem->>'threshold')::integer, 1)
          when 'connections' then c.connections >= coalesce((elem->>'threshold')::integer, 1)
          when 'internships_applied' then c.internships_applied >= coalesce((elem->>'threshold')::integer, 1)
          when 'records' then c.records >= coalesce((elem->>'threshold')::integer, 1)
          when 'skills' then c.skills >= coalesce((elem->>'threshold')::integer, 1)
          when 'experience' then c.experience >= coalesce((elem->>'threshold')::integer, 1)
          when 'achievements' then c.achievements >= coalesce((elem->>'threshold')::integer, 1)
          when 'teams' then c.teams >= coalesce((elem->>'threshold')::integer, 1)
          when 'saved' then c.saved >= coalesce((elem->>'threshold')::integer, 1)
          else false
        end
      ) as met,
      jsonb_array_length(r.items) as total
    from counts c
    cross join rules r
    where r.active = true
  )
  select e.badge_id, count(*)::integer
  from evaluated e
  where (e.mode = 'all' and e.met = e.total) or (e.mode = 'any' and e.met > 0)
  group by e.badge_id;
end;
$$;

revoke all on function public.get_badge_earned_counts() from public;
grant execute on function public.get_badge_earned_counts() to authenticated;
