-- 037_application_security.sql
-- RLS policies, grants and the ADMIN functions for applications.
--
-- STATUS: PROPOSED — NOT APPLIED. RUN ORDER: after 036.
--
-- MODEL (uses the existing admin mechanism; no recruiter role is invented)
--   admin     = a row in public.admin_users, tested with the existing public.is_admin().
--   student   = any other authenticated user.
--   anonymous = nobody; no grant, no policy, no execute.
--
--   table                                   student                admin
--   internship_applications                 SELECT own rows        SELECT all
--   internship_application_status_history   —                      SELECT all
--   (no INSERT/UPDATE/DELETE grant on either table for ANYONE: every write is an RPC)
--
-- Every admin RPC re-checks is_admin() inside the function. Hiding a button in the
-- UI is not the control; this is.
--
-- This file changes no existing policy.

do $$
begin
  if to_regclass('public.internship_applications') is null then raise exception 'Preflight failed: run 036 first.'; end if;
  if to_regprocedure('public.is_admin()') is null then raise exception 'Preflight failed: public.is_admin() missing.'; end if;
end $$;

drop policy if exists "Students can read their own internship applications" on public.internship_applications;
create policy "Students can read their own internship applications"
  on public.internship_applications for select to authenticated
  using (student_id = auth.uid());

drop policy if exists "Admins can read all internship applications" on public.internship_applications;
create policy "Admins can read all internship applications"
  on public.internship_applications for select to authenticated
  using (public.is_admin());

drop policy if exists "Admins can read application status history" on public.internship_application_status_history;
create policy "Admins can read application status history"
  on public.internship_application_status_history for select to authenticated
  using (public.is_admin());

revoke all on public.internship_applications from anon, authenticated;
revoke all on public.internship_application_status_history from anon, authenticated;
grant select on public.internship_applications to authenticated;
grant select on public.internship_application_status_history to authenticated;

-- ---------------------------------------------------------------------------
-- Admin: change an application's status (never to 'withdrawn' — that is the student's).
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_application_status(
  p_application_id uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  a public.internship_applications%rowtype;
begin
  if uid is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('submitted', 'under_review', 'shortlisted', 'selected', 'rejected') then
    raise exception 'Invalid status' using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 500 then raise exception 'Note too long' using errcode = '22023'; end if;
  select * into a from public.internship_applications where id = p_application_id for update;
  if not found then raise exception 'Application not found' using errcode = 'P0002'; end if;
  if a.status = 'withdrawn' then raise exception 'A withdrawn application cannot be changed' using errcode = 'check_violation'; end if;
  if a.status = p_status then
    return jsonb_build_object('applicationId', a.id, 'status', a.status, 'changed', false);
  end if;
  perform set_config('javlin.status_change', 'on', true);
  update public.internship_applications
    set status = p_status, status_updated_at = now(), status_updated_by = uid where id = a.id;
  perform set_config('javlin.status_change', 'off', true);
  insert into public.internship_application_status_history (application_id, from_status, to_status, changed_by, changed_by_role, note)
    values (a.id, a.status, p_status, uid, 'admin', nullif(btrim(p_note), ''));
  return jsonb_build_object('applicationId', a.id, 'status', p_status, 'changed', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: per-internship counts. Real applications only — outbound clicks on
-- external links are not recorded anywhere and are never counted here.
-- Includes internships that were switched back to external but still hold history.
-- ---------------------------------------------------------------------------
create or replace function public.admin_internship_application_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'internshipId', c.id, 'title', c.title, 'organization', c.organization,
      'applicationMode', c.application_mode, 'status', c.status,
      'total', c.total, 'active', c.active, 'submitted', c.submitted, 'underReview', c.under_review,
      'shortlisted', c.shortlisted, 'selected', c.selected, 'rejected', c.rejected, 'withdrawn', c.withdrawn
    ) order by c.created_at desc)
    from (
      select o.id, o.title, o.organization, o.application_mode, o.status, o.created_at,
             count(a.id)::int as total,
             (count(a.id) filter (where a.status <> 'withdrawn'))::int as active,
             (count(a.id) filter (where a.status = 'submitted'))::int as submitted,
             (count(a.id) filter (where a.status = 'under_review'))::int as under_review,
             (count(a.id) filter (where a.status = 'shortlisted'))::int as shortlisted,
             (count(a.id) filter (where a.status = 'selected'))::int as selected,
             (count(a.id) filter (where a.status = 'rejected'))::int as rejected,
             (count(a.id) filter (where a.status = 'withdrawn'))::int as withdrawn
      from public.opportunities o
      left join public.internship_applications a on a.internship_id = o.id
      where o.category = 'internship'
      group by o.id
      having o.application_mode = 'javlin' or count(a.id) > 0
    ) c
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin: applicant table (light columns only; snapshots are fetched per application).
-- Search is a plain case-insensitive substring match — no LIKE wildcards from the user.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_internship_applications(
  p_internship_id uuid,
  p_status text default null,
  p_search text default null,
  p_newest_first boolean default true,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 25), 1), 100);
  off int := greatest(coalesce(p_offset, 0), 0);
  needle text := lower(btrim(coalesce(p_search, '')));
  total int;
  rows jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  if p_status is not null and p_status not in ('submitted','under_review','shortlisted','selected','rejected','withdrawn') then
    raise exception 'Invalid status filter' using errcode = '22023';
  end if;

  select count(*) into total from public.internship_applications a
    where a.internship_id = p_internship_id
      and (p_status is null or a.status = p_status)
      and (needle = '' or strpos(lower(a.applicant_snapshot ->> 'fullName'), needle) > 0
                       or strpos(lower(a.applicant_snapshot ->> 'email'), needle) > 0
                       or strpos(lower(a.applicant_snapshot ->> 'college'), needle) > 0);

  select coalesce(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb) into rows from (
    select a.id, a.status, a.submitted_at as "submittedAt", a.resume_type as "resumeType", a.resume_title as "resumeTitle",
           a.applicant_snapshot ->> 'fullName' as "applicantName", a.applicant_snapshot ->> 'email' as "applicantEmail",
           a.applicant_snapshot ->> 'college' as "applicantCollege"
    from public.internship_applications a
    where a.internship_id = p_internship_id
      and (p_status is null or a.status = p_status)
      and (needle = '' or strpos(lower(a.applicant_snapshot ->> 'fullName'), needle) > 0
                       or strpos(lower(a.applicant_snapshot ->> 'email'), needle) > 0
                       or strpos(lower(a.applicant_snapshot ->> 'college'), needle) > 0)
    order by case when p_newest_first then a.submitted_at end desc,
             case when not p_newest_first then a.submitted_at end asc, a.id
    limit lim offset off
  ) t;
  return jsonb_build_object('total', total, 'rows', rows);
end;
$$;

revoke all on function public.admin_set_application_status(uuid, text, text) from public, anon;
revoke all on function public.admin_internship_application_stats() from public, anon;
revoke all on function public.admin_list_internship_applications(uuid, text, text, boolean, integer, integer) from public, anon;
grant execute on function public.admin_set_application_status(uuid, text, text) to authenticated;
grant execute on function public.admin_internship_application_stats() to authenticated;
grant execute on function public.admin_list_internship_applications(uuid, text, text, boolean, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual; no data loss — policies and functions only)
--   drop function if exists public.admin_list_internship_applications(uuid, text, text, boolean, integer, integer);
--   drop function if exists public.admin_internship_application_stats();
--   drop function if exists public.admin_set_application_status(uuid, text, text);
--   drop policy if exists "Admins can read application status history" on public.internship_application_status_history;
--   drop policy if exists "Admins can read all internship applications" on public.internship_applications;
--   drop policy if exists "Students can read their own internship applications" on public.internship_applications;
--   revoke select on public.internship_applications, public.internship_application_status_history from authenticated;
-- ---------------------------------------------------------------------------
