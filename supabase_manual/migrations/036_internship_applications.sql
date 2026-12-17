-- 036_internship_applications.sql
-- The REAL internship application entity, its status history, and the two
-- student-facing RPCs (read the form, submit, withdraw).
--
-- STATUS: PROPOSED — NOT APPLIED. RUN ORDER: after 035. Requires public.student_resumes
-- (prerequisite_resume_tables/001–002), public.profiles, public.colleges,
-- public.profile_contacts (migration 011).
--
-- RELATIONSHIP TO THE EARLIER public.internship_resume_applications
--   That table (superseded/003, if you ever ran it) only logs "this resume was chosen
--   before opening a company link". It is NOT an application, is no longer written by
--   the app, and is neither read nor altered here. Do not run superseded/003 on a new
--   project. If it already exists, leave it; it is simply unused.
--
-- WHAT COUNTS AS AN APPLICATION
--   One row here, created only by submit_internship_application(), only for a published,
--   open, JAVLIN-mode internship. An external-mode "Apply Now" never touches this table.
--
-- SNAPSHOTS (immutable)
--   applicant_snapshot, resume_snapshot, qa_snapshot, internship_title and organization
--   are copied at submission and can never be updated again — by anyone — because a
--   trigger rejects it. Status is the only mutable data, and only through the RPCs.
--
-- DUPLICATE RULES (decision, documented)
--   At most ONE ACTIVE application per student per internship (partial unique index on
--   status <> 'withdrawn'). After withdrawing, a student MAY apply again; the withdrawn
--   row is kept. Retries of the same click are idempotent via client_request_id.
--
-- TRANSACTIONS: every RPC is a single function call = a single transaction. A submit
-- either writes the application, and its history row, or nothing.

do $$
begin
  if to_regclass('public.internship_questions') is null then raise exception 'Preflight failed: run 035 first.'; end if;
  if to_regclass('public.student_resumes') is null then
    raise exception 'Preflight failed: public.student_resumes is missing (run prerequisite_resume_tables/001 and 002).';
  end if;
  if to_regclass('public.profiles') is null or to_regclass('public.colleges') is null then
    raise exception 'Preflight failed: public.profiles / public.colleges are missing.';
  end if;
  if to_regclass('public.profile_contacts') is null then
    raise exception 'Preflight failed: public.profile_contacts is missing (migration 011).';
  end if;
end $$;

create table if not exists public.internship_applications (
  id                   uuid primary key default gen_random_uuid(),
  internship_id        uuid not null references public.opportunities (id) on delete restrict,
  student_id           uuid not null references auth.users (id) on delete cascade,
  client_request_id    uuid not null,
  status               text not null default 'submitted'
                         check (status in ('submitted','under_review','shortlisted','selected','rejected','withdrawn')),
  submitted_at         timestamptz not null default now(),
  status_updated_at    timestamptz not null default now(),
  status_updated_by    uuid,
  -- Snapshots: copied once, never rewritten.
  internship_title     text not null,
  organization         text not null,
  applicant_snapshot   jsonb not null,
  resume_type          text not null check (resume_type in ('builder', 'external')),
  resume_id            uuid references public.student_resumes (id) on delete set null,  -- reference only; may go null
  resume_title         text not null,
  external_resume_url  text,
  resume_snapshot      jsonb not null,
  qa_snapshot          jsonb not null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint internship_applications_resume_shape check (
    (resume_type = 'builder'  and external_resume_url is null)
    or (resume_type = 'external' and external_resume_url ~ '^https://[^[:space:]]+$')
  ),
  constraint internship_applications_snapshot_types check (
    jsonb_typeof(applicant_snapshot) = 'object'
    and jsonb_typeof(resume_snapshot) = 'object'
    and jsonb_typeof(qa_snapshot) = 'array'
  ),
  constraint internship_applications_size check (
    octet_length(applicant_snapshot::text) <= 8192
    and octet_length(resume_snapshot::text) <= 70000
    and octet_length(qa_snapshot::text) <= 60000
  )
);

-- One ACTIVE application per student per internship; withdrawn rows don't count.
create unique index if not exists internship_applications_one_active
  on public.internship_applications (student_id, internship_id) where status <> 'withdrawn';
-- Idempotency for retried submissions.
create unique index if not exists internship_applications_request_once
  on public.internship_applications (student_id, client_request_id);
create index if not exists internship_applications_by_internship
  on public.internship_applications (internship_id, submitted_at desc, id);
create index if not exists internship_applications_by_student
  on public.internship_applications (student_id, submitted_at desc);

create table if not exists public.internship_application_status_history (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.internship_applications (id) on delete cascade,
  from_status    text,
  to_status      text not null,
  changed_by     uuid,
  changed_by_role text not null check (changed_by_role in ('student', 'admin')),
  note           text check (note is null or char_length(note) <= 500),
  changed_at     timestamptz not null default now()
);
create index if not exists internship_application_history_by_app
  on public.internship_application_status_history (application_id, changed_at);

alter table public.internship_applications enable row level security;
alter table public.internship_application_status_history enable row level security;
-- Policies and grants are in 037 so the whole security surface reads in one file.
revoke all on public.internship_applications from anon, authenticated;
revoke all on public.internship_application_status_history from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Immutability + status guard. Applies to EVERY role, including admins and the owner.
-- ---------------------------------------------------------------------------
drop trigger if exists internship_applications_set_updated_at on public.internship_applications;
create trigger internship_applications_set_updated_at before update on public.internship_applications
  for each row execute function public.set_updated_at();

create or replace function public.internship_applications_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.id, new.internship_id, new.student_id, new.client_request_id, new.submitted_at, new.created_at,
      new.internship_title, new.organization, new.applicant_snapshot, new.resume_type, new.resume_title,
      new.external_resume_url, new.resume_snapshot, new.qa_snapshot)
     is distinct from
     (old.id, old.internship_id, old.student_id, old.client_request_id, old.submitted_at, old.created_at,
      old.internship_title, old.organization, old.applicant_snapshot, old.resume_type, old.resume_title,
      old.external_resume_url, old.resume_snapshot, old.qa_snapshot) then
    raise exception 'A submitted application and its snapshots cannot be modified' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('javlin.status_change', true), '') <> 'on' then
    raise exception 'Application status can only be changed through the status functions' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists internship_applications_guard_trg on public.internship_applications;
create trigger internship_applications_guard_trg before update on public.internship_applications
  for each row execute function public.internship_applications_guard();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Open = published JAVLIN-mode internship whose deadline (if any) has not passed.
-- The precise deadline_at (migration 013) wins; otherwise the legacy date is the
-- whole IST day. deadline_at is read through to_jsonb so this still compiles on a
-- project where 013 has not been applied.
create or replace function public.internship_accepts_applications(o public.opportunities)
returns boolean
language sql
stable
as $$
  select o.category = 'internship'
     and o.status = 'published'
     and o.application_mode = 'javlin'
     and case
           when (to_jsonb(o) ->> 'deadline_at') is not null
             then (to_jsonb(o) ->> 'deadline_at')::timestamptz > now()
           when o.deadline is not null
             then o.deadline >= (now() at time zone 'Asia/Kolkata')::date
           else true
         end;
$$;

-- Validates ONE answer against ONE question and returns the normalised value,
-- or NULL when an optional question was left blank. Raises on anything invalid.
create or replace function public.validate_internship_answer(q public.internship_questions, a jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  s text;
  lim int;
  item jsonb;
  picked text[] := '{}';
  out jsonb := '[]'::jsonb;
  opt jsonb;
begin
  if a is null or jsonb_typeof(a) = 'null'
     or (jsonb_typeof(a) = 'string' and btrim(a #>> '{}') = '')
     or (jsonb_typeof(a) = 'array' and jsonb_array_length(a) = 0) then
    if q.is_required then
      raise exception 'invalid_answer: required question not answered (%)', q.id using errcode = '22023';
    end if;
    return null;
  end if;

  if q.question_type in ('short_text', 'long_text') then
    if jsonb_typeof(a) <> 'string' then raise exception 'invalid_answer: text expected (%)', q.id using errcode = '22023'; end if;
    s := btrim(a #>> '{}');
    lim := case when q.question_type = 'short_text' then 300 else 3000 end;
    if char_length(s) > lim then
      raise exception 'invalid_answer: answer too long (%)', q.id using errcode = '22023';
    end if;
    return to_jsonb(s);

  elsif q.question_type = 'yes_no' then
    if jsonb_typeof(a) = 'boolean' then return to_jsonb(case when a::text = 'true' then 'yes' else 'no' end); end if;
    if jsonb_typeof(a) = 'string' and lower(a #>> '{}') in ('yes', 'no') then return to_jsonb(lower(a #>> '{}')); end if;
    raise exception 'invalid_answer: yes or no expected (%)', q.id using errcode = '22023';

  elsif q.question_type = 'single_choice' then
    if jsonb_typeof(a) <> 'string' or not (q.options ? (a #>> '{}')) then
      raise exception 'invalid_answer: not one of the options (%)', q.id using errcode = '22023';
    end if;
    return a;

  elsif q.question_type = 'multiple_choice' then
    if jsonb_typeof(a) <> 'array' then raise exception 'invalid_answer: list expected (%)', q.id using errcode = '22023'; end if;
    for item in select value from jsonb_array_elements(a) loop
      if jsonb_typeof(item) <> 'string' or not (q.options ? (item #>> '{}')) then
        raise exception 'invalid_answer: not one of the options (%)', q.id using errcode = '22023';
      end if;
      if (item #>> '{}') = any (picked) then
        raise exception 'invalid_answer: duplicate choice (%)', q.id using errcode = '22023';
      end if;
      picked := picked || (item #>> '{}');
    end loop;
    -- Stored in the admin's option order so exports are stable.
    for opt in select value from jsonb_array_elements(q.options) loop
      if (opt #>> '{}') = any (picked) then out := out || opt; end if;
    end loop;
    return out;

  elsif q.question_type = 'number' then
    if jsonb_typeof(a) <> 'number' or abs((a #>> '{}')::numeric) > 1000000000000 then
      raise exception 'invalid_answer: number expected (%)', q.id using errcode = '22023';
    end if;
    return a;
  end if;
  raise exception 'invalid_answer: unsupported question type (%)', q.id using errcode = '22023';
end;
$$;

-- ---------------------------------------------------------------------------
-- Student RPC 1: the form for one internship (active questions only).
-- ---------------------------------------------------------------------------
create or replace function public.get_internship_application_form(p_internship_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  o public.opportunities%rowtype;
  existing public.internship_applications%rowtype;
begin
  if uid is null then raise exception 'Sign in to continue' using errcode = '42501'; end if;
  select * into o from public.opportunities where id = p_internship_id;
  if not found or o.category <> 'internship' or o.status <> 'published' then
    raise exception 'This internship is not available' using errcode = 'P0002';
  end if;
  if o.application_mode <> 'javlin' then
    raise exception 'not_javlin_mode: this internship applies on the company website' using errcode = 'P0002';
  end if;

  select * into existing from public.internship_applications
    where student_id = uid and internship_id = p_internship_id and status <> 'withdrawn';

  return jsonb_build_object(
    'internship', jsonb_build_object('id', o.id, 'title', o.title, 'organization', o.organization,
                                     'accepting', public.internship_accepts_applications(o)),
    'existingApplication', case when existing.id is null then null
                                else jsonb_build_object('id', existing.id, 'status', existing.status, 'submittedAt', existing.submitted_at) end,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'type', question_type, 'text', question_text,
                                          'required', is_required, 'options', options) order by display_order)
      from public.internship_questions where internship_id = p_internship_id and is_active
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Student RPC 2: submit. Nothing the client sends is trusted except the ids it
-- names (re-checked against auth.uid()), the answers (validated) and the consent flag.
-- ---------------------------------------------------------------------------
create or replace function public.submit_internship_application(
  p_internship_id uuid,
  p_resume_id uuid,
  p_answers jsonb,
  p_share_phone boolean,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  o public.opportunities%rowtype;
  r public.student_resumes%rowtype;
  q public.internship_questions%rowtype;
  existing public.internship_applications%rowtype;
  inserted public.internship_applications%rowtype;
  prof record;
  mail text;
  phone text;
  applicant jsonb;
  resume_snap jsonb;
  qa jsonb := '[]'::jsonb;
  norm jsonb;
  known text[] := '{}';
  k text;
begin
  if uid is null then raise exception 'Sign in to continue' using errcode = '42501'; end if;
  if p_request_id is null then raise exception 'Missing request id' using errcode = '22023'; end if;
  if p_answers is null then p_answers := '{}'::jsonb; end if;
  if jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 40000 then
    raise exception 'invalid_answer: malformed answers' using errcode = '22023';
  end if;

  -- A retried click returns the application the first click created.
  select * into existing from public.internship_applications where student_id = uid and client_request_id = p_request_id;
  if found then
    return jsonb_build_object('result', 'duplicate_request', 'applicationId', existing.id, 'status', existing.status,
                              'submittedAt', existing.submitted_at);
  end if;

  select * into o from public.opportunities where id = p_internship_id;
  if not found or o.category <> 'internship' then raise exception 'This internship is not available' using errcode = 'P0002'; end if;
  if o.application_mode <> 'javlin' then
    raise exception 'not_javlin_mode: this internship applies on the company website' using errcode = 'P0002';
  end if;
  if not public.internship_accepts_applications(o) then
    raise exception 'closed: this internship is not accepting applications' using errcode = 'P0002';
  end if;

  select * into existing from public.internship_applications
    where student_id = uid and internship_id = p_internship_id and status <> 'withdrawn';
  if found then
    return jsonb_build_object('result', 'already_applied', 'applicationId', existing.id, 'status', existing.status,
                              'submittedAt', existing.submitted_at);
  end if;

  -- Ownership: someone else's resume id is indistinguishable from a missing one.
  select * into r from public.student_resumes where id = p_resume_id and user_id = uid;
  if not found then raise exception 'resume_not_found' using errcode = 'P0002'; end if;
  if r.kind = 'builder' then
    resume_snap := jsonb_build_object('kind', 'builder', 'title', r.title, 'template', r.template, 'content', r.content);
  else
    resume_snap := jsonb_build_object('kind', 'external', 'title', r.title, 'provider', r.external_provider, 'url', r.external_url);
  end if;

  -- Questions + answers: validate every active question; reject answers to unknown ids.
  for q in select * from public.internship_questions
           where internship_id = p_internship_id and is_active order by display_order loop
    known := known || q.id::text;
    norm := public.validate_internship_answer(q, p_answers -> q.id::text);
    qa := qa || jsonb_build_object('questionId', q.id, 'type', q.question_type, 'text', q.question_text,
                                   'required', q.is_required, 'options', q.options, 'answer', norm);
  end loop;
  for k in select jsonb_object_keys(p_answers) loop
    if not (k = any (known)) then
      raise exception 'invalid_answer: unknown question' using errcode = '22023';
    end if;
  end loop;

  -- Applicant snapshot: only fields the student already has on JAVLIN, plus a phone
  -- number ONLY when they ticked the consent box (it is private on their profile).
  select p.full_name, p.course, p.year_of_study, p.graduation_year, c.name as college
    into prof from public.profiles p left join public.colleges c on c.id = p.college_id where p.user_id = uid;
  if not found then raise exception 'profile_incomplete' using errcode = 'P0002'; end if;
  select u.email into mail from auth.users u where u.id = uid;
  if coalesce(p_share_phone, false) then
    select pc.phone_number into phone from public.profile_contacts pc where pc.user_id = uid;
  end if;
  applicant := jsonb_build_object(
    'fullName', prof.full_name, 'email', mail, 'college', prof.college, 'course', prof.course,
    'yearOfStudy', prof.year_of_study, 'graduationYear', prof.graduation_year,
    'phone', phone, 'phoneShared', coalesce(p_share_phone, false) and phone is not null);

  begin
    insert into public.internship_applications (
      internship_id, student_id, client_request_id, internship_title, organization,
      applicant_snapshot, resume_type, resume_id, resume_title, external_resume_url, resume_snapshot, qa_snapshot
    ) values (
      o.id, uid, p_request_id, o.title, o.organization,
      applicant, r.kind, r.id, r.title, case when r.kind = 'external' then r.external_url else null end,
      resume_snap, qa
    ) returning * into inserted;
  exception when unique_violation then
    -- A concurrent call won the race. Return what it stored.
    select * into existing from public.internship_applications
      where student_id = uid and (client_request_id = p_request_id or (internship_id = p_internship_id and status <> 'withdrawn'))
      order by submitted_at limit 1;
    return jsonb_build_object(
      'result', case when existing.client_request_id = p_request_id then 'duplicate_request' else 'already_applied' end,
      'applicationId', existing.id, 'status', existing.status, 'submittedAt', existing.submitted_at);
  end;

  insert into public.internship_application_status_history (application_id, from_status, to_status, changed_by, changed_by_role)
    values (inserted.id, null, 'submitted', uid, 'student');

  return jsonb_build_object('result', 'created', 'applicationId', inserted.id, 'status', inserted.status,
                            'submittedAt', inserted.submitted_at);
end;
$$;

-- ---------------------------------------------------------------------------
-- Student RPC 3: withdraw. The only status a student can set, only on their own row.
-- ---------------------------------------------------------------------------
create or replace function public.withdraw_internship_application(p_application_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  a public.internship_applications%rowtype;
begin
  if uid is null then raise exception 'Sign in to continue' using errcode = '42501'; end if;
  select * into a from public.internship_applications where id = p_application_id and student_id = uid for update;
  if not found then raise exception 'Application not found' using errcode = 'P0002'; end if;
  if a.status not in ('submitted', 'under_review', 'shortlisted') then
    raise exception 'This application can no longer be withdrawn' using errcode = 'check_violation';
  end if;
  perform set_config('javlin.status_change', 'on', true);
  update public.internship_applications
    set status = 'withdrawn', status_updated_at = now(), status_updated_by = uid where id = a.id;
  perform set_config('javlin.status_change', 'off', true);
  insert into public.internship_application_status_history (application_id, from_status, to_status, changed_by, changed_by_role)
    values (a.id, a.status, 'withdrawn', uid, 'student');
  return jsonb_build_object('applicationId', a.id, 'status', 'withdrawn');
end;
$$;

revoke all on function public.get_internship_application_form(uuid) from public, anon;
revoke all on function public.submit_internship_application(uuid, uuid, jsonb, boolean, uuid) from public, anon;
revoke all on function public.withdraw_internship_application(uuid) from public, anon;
revoke all on function public.validate_internship_answer(public.internship_questions, jsonb) from public, anon, authenticated;
revoke all on function public.internship_accepts_applications(public.opportunities) from public, anon, authenticated;
grant execute on function public.get_internship_application_form(uuid) to authenticated;
grant execute on function public.submit_internship_application(uuid, uuid, jsonb, boolean, uuid) to authenticated;
grant execute on function public.withdraw_internship_application(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual). IRREVERSIBLE: deletes every application and its snapshots.
-- Export first (admin Applications view → Download ZIP) if any exist.
--   drop function if exists public.withdraw_internship_application(uuid);
--   drop function if exists public.submit_internship_application(uuid, uuid, jsonb, boolean, uuid);
--   drop function if exists public.get_internship_application_form(uuid);
--   drop function if exists public.validate_internship_answer(public.internship_questions, jsonb);
--   drop function if exists public.internship_accepts_applications(public.opportunities);
--   drop table if exists public.internship_application_status_history;
--   drop table if exists public.internship_applications;
--   drop function if exists public.internship_applications_guard();
-- ---------------------------------------------------------------------------
