-- 034_internship_application_modes.sql
-- Adds the per-internship application mode.
--
-- STATUS: PROPOSED — NOT APPLIED. Review, then run in the Supabase SQL Editor.
-- RUN ORDER: prerequisite_resume_tables/001 + 002 (student_resumes), then 034 → 035 → 036 → 037 → 038.
--
-- WHAT THIS CHANGES (public.opportunities only)
--   application_mode text not null default 'external'  -- 'external' | 'javlin'
--   + a guard trigger.
--   `application_url` ALREADY EXISTS (migration 001) and is reused as the company URL.
--
-- COMPATIBILITY / WHY THE DEFAULT IS 'external'
--   Today every internship's Apply Now opens application_url. Defaulting every
--   existing row to 'external' keeps that behaviour byte-for-byte; nothing flips
--   to the JAVLIN workflow until an admin chooses it.
--
-- WHY A TRIGGER, NOT A CHECK, FOR "external needs a URL"
--   Existing internship rows may have a NULL or http:// application_url. A table
--   CHECK would make them un-updatable (e.g. toggling `featured`). The trigger
--   enforces the rule only when a row is inserted, or when its mode or URL is
--   being changed, so legacy rows stay editable but nothing new can be saved
--   without a valid https URL in external mode.
--
-- RLS / GRANTS: unchanged. Writes to opportunities remain governed by the
-- existing admin policies; this file adds none and widens none.
--
-- ROLLBACK (see bottom): dropping the column discards every admin's mode choice
-- (all internships fall back to external behaviour). It does not touch applications.

do $$
begin
  if to_regclass('public.opportunities') is null then
    raise exception 'Preflight failed: public.opportunities does not exist.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema='public' and table_name='opportunities' and column_name='application_url') then
    raise exception 'Preflight failed: opportunities.application_url is missing (migration 001).';
  end if;
end $$;

alter table public.opportunities
  add column if not exists application_mode text not null default 'external';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'opportunities_application_mode_check') then
    alter table public.opportunities
      add constraint opportunities_application_mode_check
      check (application_mode in ('external', 'javlin'));
  end if;
end $$;

comment on column public.opportunities.application_mode is
  'external = Apply Now redirects to application_url, no JAVLIN application exists. javlin = internal application workflow. Only meaningful for category = internship.';

create or replace function public.opportunities_application_mode_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.application_mode = 'javlin' and new.category <> 'internship' then
    raise exception 'Apply with JAVLIN is only available for internships' using errcode = 'check_violation';
  end if;

  if new.category = 'internship' and new.application_mode = 'external' and (
       tg_op = 'INSERT'
       or old.application_mode is distinct from new.application_mode
       or old.application_url  is distinct from new.application_url
     ) then
    if new.application_url is null or new.application_url !~ '^https://[^[:space:]]+$' or char_length(new.application_url) > 2000 then
      raise exception 'An internship that applies on the company website needs a valid https:// application URL'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists opportunities_application_mode_guard_trg on public.opportunities;
create trigger opportunities_application_mode_guard_trg
  before insert or update on public.opportunities
  for each row execute function public.opportunities_application_mode_guard();

-- ---------------------------------------------------------------------------
-- ROLLBACK (manual; partially reversible)
--   drop trigger if exists opportunities_application_mode_guard_trg on public.opportunities;
--   drop function if exists public.opportunities_application_mode_guard();
--   alter table public.opportunities drop constraint if exists opportunities_application_mode_check;
--   alter table public.opportunities drop column if exists application_mode;  -- IRREVERSIBLE: loses mode choices
--   Do this only after 036–038 are rolled back (they read application_mode).
-- ---------------------------------------------------------------------------
