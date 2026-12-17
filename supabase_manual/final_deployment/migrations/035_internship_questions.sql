-- 035_internship_questions.sql
-- Admin-configurable, internship-specific application questions.
--
-- STATUS: PROPOSED — NOT APPLIED. RUN ORDER: after 034.
--
-- DESIGN
--   * public.internship_questions holds the CURRENT configuration only. Submitted
--     applications never read it back: each application stores its own copy of the
--     question text, type, options and answer (036). Editing or deleting a
--     question here therefore cannot change history.
--   * Students have NO table access. They fetch the form through the RPC in 036
--     (get_internship_application_form), which only serves published JAVLIN-mode
--     internships and only active questions.
--   * Admins read through RLS and WRITE ONLY THROUGH admin_replace_internship_questions(),
--     one atomic call that validates the whole list. There are no table write grants.
--   * Switching an internship to external mode leaves its questions stored but
--     inert: nothing serves them and submit_internship_application() refuses
--     non-javlin internships.

do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='opportunities' and column_name='application_mode') then
    raise exception 'Preflight failed: run 034 first.';
  end if;
  if to_regprocedure('public.is_admin()') is null then
    raise exception 'Preflight failed: public.is_admin() is missing (migration 001).';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Preflight failed: public.set_updated_at() is missing (migration 001).';
  end if;
end $$;

create or replace function public.is_valid_question_options(p jsonb)
returns boolean
language sql
immutable
as $$
  -- coalesce: a NULL/absent list must be INVALID (a NULL would otherwise pass a CHECK).
  select coalesce(
    jsonb_typeof(p) = 'array'
    and jsonb_array_length(p) between 2 and 12
    and not exists (
      select 1 from jsonb_array_elements(p) e
      where jsonb_typeof(e) <> 'string'
         or char_length(btrim(e #>> '{}')) not between 1 and 100
    )
    and (select count(distinct lower(btrim(e #>> '{}'))) from jsonb_array_elements(p) e) = jsonb_array_length(p),
    false);
$$;

create table if not exists public.internship_questions (
  id            uuid primary key default gen_random_uuid(),
  internship_id uuid not null references public.opportunities (id) on delete cascade,
  question_type text not null check (question_type in
                  ('short_text', 'long_text', 'yes_no', 'single_choice', 'multiple_choice', 'number')),
  question_text text not null check (char_length(btrim(question_text)) between 1 and 300),
  is_required   boolean not null default false,
  options       jsonb,
  display_order integer not null default 0 check (display_order >= 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint internship_questions_options_shape check (
    (question_type in ('single_choice', 'multiple_choice') and public.is_valid_question_options(options))
    or (question_type not in ('single_choice', 'multiple_choice') and options is null)
  )
);

create index if not exists internship_questions_by_internship
  on public.internship_questions (internship_id, display_order);

drop trigger if exists internship_questions_set_updated_at on public.internship_questions;
create trigger internship_questions_set_updated_at before update on public.internship_questions
  for each row execute function public.set_updated_at();

-- Questions may only belong to internships.
create or replace function public.internship_questions_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not exists (select 1 from public.opportunities o where o.id = new.internship_id and o.category = 'internship') then
    raise exception 'Questions can only be attached to internships' using errcode = 'check_violation';
  end if;
  if tg_op = 'UPDATE' and new.internship_id is distinct from old.internship_id then
    raise exception 'A question cannot move between internships' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists internship_questions_guard_trg on public.internship_questions;
create trigger internship_questions_guard_trg before insert or update on public.internship_questions
  for each row execute function public.internship_questions_guard();

alter table public.internship_questions enable row level security;

drop policy if exists "Admins can read internship questions" on public.internship_questions;
create policy "Admins can read internship questions"
  on public.internship_questions for select to authenticated
  using (public.is_admin());
-- No insert/update/delete policy and no write grant: see admin_replace_internship_questions().

revoke all on public.internship_questions from anon, authenticated;
grant select on public.internship_questions to authenticated;

-- ---------------------------------------------------------------------------
-- Atomic admin save. p_questions is the COMPLETE desired list, in display order:
--   [{ "id": "<uuid, omit for new>", "type": "...", "text": "...", "required": bool,
--      "options": ["a","b"] | null, "active": bool }, ...]
-- Questions missing from the list are deleted (history is unaffected: snapshots).
-- ---------------------------------------------------------------------------
create or replace function public.admin_replace_internship_questions(
  p_internship_id uuid,
  p_questions jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  q jsonb;
  pos int := 0;
  qid uuid;
  qtype text;
  qtext text;
  qopts jsonb;
  keep uuid[] := '{}';
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.opportunities where id = p_internship_id and category = 'internship') then
    raise exception 'Internship not found' using errcode = 'P0002';
  end if;
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Questions must be a list' using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) > 30 then
    raise exception 'At most 30 questions per internship' using errcode = '22023';
  end if;

  -- Validate everything before writing anything.
  for q in select value from jsonb_array_elements(p_questions) loop
    qtype := q ->> 'type';
    qtext := btrim(coalesce(q ->> 'text', ''));
    if jsonb_typeof(q) <> 'object' then raise exception 'Invalid question' using errcode = '22023'; end if;
    if qtype is null or qtype not in ('short_text','long_text','yes_no','single_choice','multiple_choice','number') then
      raise exception 'Invalid question type: %', coalesce(qtype, 'null') using errcode = '22023';
    end if;
    if char_length(qtext) not between 1 and 300 then
      raise exception 'Question text must be 1–300 characters' using errcode = '22023';
    end if;
    if qtype in ('single_choice', 'multiple_choice') then
      if not public.is_valid_question_options(q -> 'options') then
        raise exception 'Choice questions need 2–12 distinct options of up to 100 characters' using errcode = '22023';
      end if;
    elsif q -> 'options' is not null and jsonb_typeof(q -> 'options') <> 'null' then
      raise exception 'Only choice questions have options' using errcode = '22023';
    end if;
    if q ? 'id' and jsonb_typeof(q -> 'id') <> 'null' then
      begin
        qid := (q ->> 'id')::uuid;
      exception when invalid_text_representation then
        raise exception 'Invalid question id' using errcode = '22023';
      end;
      if exists (select 1 from public.internship_questions where id = qid and internship_id <> p_internship_id) then
        raise exception 'Question id belongs to another internship' using errcode = '42501';
      end if;
    end if;
  end loop;

  for q in select value from jsonb_array_elements(p_questions) loop
    pos := pos + 1;
    qid := case when q ? 'id' and jsonb_typeof(q -> 'id') <> 'null' then (q ->> 'id')::uuid else gen_random_uuid() end;
    qtype := q ->> 'type';
    qopts := case when qtype in ('single_choice','multiple_choice') then q -> 'options' else null end;
    insert into public.internship_questions
      (id, internship_id, question_type, question_text, is_required, options, display_order, is_active)
    values
      (qid, p_internship_id, qtype, btrim(q ->> 'text'),
       coalesce((q ->> 'required')::boolean, false), qopts, pos,
       coalesce((q ->> 'active')::boolean, true))
    on conflict (id) do update set
      question_type = excluded.question_type,
      question_text = excluded.question_text,
      is_required   = excluded.is_required,
      options       = excluded.options,
      display_order = excluded.display_order,
      is_active     = excluded.is_active;
    keep := keep || qid;
  end loop;

  delete from public.internship_questions
    where internship_id = p_internship_id and not (id = any (keep));

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', id, 'type', question_type, 'text', question_text, 'required', is_required,
      'options', options, 'active', is_active) order by display_order)
    from public.internship_questions where internship_id = p_internship_id
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_replace_internship_questions(uuid, jsonb) from public, anon;
grant execute on function public.admin_replace_internship_questions(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual). Deletes every configured question; applications are unaffected.
--   drop function if exists public.admin_replace_internship_questions(uuid, jsonb);
--   drop table if exists public.internship_questions;           -- IRREVERSIBLE for question config
--   drop function if exists public.internship_questions_guard();
--   drop function if exists public.is_valid_question_options(jsonb);
-- ---------------------------------------------------------------------------
