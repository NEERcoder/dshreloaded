-- 001_resume_schema.sql
-- JAVLIN Resume Builder + External Resume — table, constraints, triggers.
--
-- STATUS: PROPOSED — NOT APPLIED. Review, then run in the Supabase SQL Editor.
-- RUN ORDER: 1 of 2 (then 002).
--
-- WHAT THIS CREATES (nothing existing is altered, dropped or re-granted)
--   public.student_resumes   one row per resume a student keeps: either a
--                            structured JAVLIN resume (jsonb text, never a file)
--                            or a link to a resume hosted elsewhere.
--   + indexes, an updated_at trigger (reuses public.set_updated_at() from 001),
--     and two guard triggers that enforce the default-resume rule.
--
-- DEPENDS ON (checked below): public.opportunities, public.set_updated_at(),
--   auth.users.
--
-- STORAGE: zero. No bucket, no file, no base64. Content is small text in jsonb
--   (capped at 64 KB per row) and the PDF is generated in the browser on demand.
--
-- RLS IS ENABLED IN 002, NOT HERE. Do not leave this half-applied: run 002
-- immediately after, before the app is deployed against this table. Until 002
-- runs the table has RLS off but also NO grants to anon/authenticated (we revoke
-- below), so PostgREST cannot read it in the meantime.

-- ---------------------------------------------------------------------------
-- Preflight — fails loudly instead of half-creating things.
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('public.opportunities') is null then
    raise exception 'Preflight failed: public.opportunities does not exist.';
  end if;
  if to_regprocedure('public.set_updated_at()') is null then
    raise exception 'Preflight failed: public.set_updated_at() does not exist (migration 001).';
  end if;
  if to_regclass('auth.users') is null then
    raise exception 'Preflight failed: auth.users is not visible to this role.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.student_resumes (
  id                uuid primary key default gen_random_uuid(),
  -- Defaults to the caller so the client never has to be trusted with it; the
  -- insert policy in 002 additionally requires user_id = auth.uid().
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title             text not null check (char_length(btrim(title)) between 1 and 80),
  kind              text not null check (kind in ('builder', 'external')),
  template          text check (template in ('minimal', 'modern')),
  content           jsonb,
  external_provider text check (external_provider in ('google_drive', 'google_docs', 'canva', 'other')),
  external_url      text,
  is_default        boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  -- A builder resume is structured text; an external resume is only a link.
  constraint student_resumes_shape check (
    (
      kind = 'builder'
      and content is not null
      and jsonb_typeof(content) = 'object'
      and template is not null
      and external_provider is null
      and external_url is null
    ) or (
      kind = 'external'
      and content is null
      and template is null
      and external_provider is not null
      and external_url is not null
      and external_url ~ '^https://[^[:space:]]+$'
      and char_length(external_url) <= 500
    )
  ),
  -- Structured content is text. 64 KB is far above any real resume and far below
  -- anything that could be a smuggled file.
  constraint student_resumes_content_size check (content is null or octet_length(content::text) <= 65536)
);

comment on table public.student_resumes is
  'A student''s resumes. kind=builder stores structured text in content; kind=external stores only a link the student pasted. Never a file.';
comment on column public.student_resumes.external_url is
  'Student-supplied HTTPS link. JAVLIN never fetches it, so it cannot know whether the file is shared with recruiters.';

-- At most one default per student, enforced by the database, not the client.
create unique index if not exists student_resumes_one_default
  on public.student_resumes (user_id) where is_default;
create index if not exists student_resumes_user_idx
  on public.student_resumes (user_id, updated_at desc);

drop trigger if exists student_resumes_set_updated_at on public.student_resumes;
create trigger student_resumes_set_updated_at before update on public.student_resumes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Guard trigger: ownership is immutable, 10-resume cap, default bookkeeping.
-- Runs as the caller (security invoker) so RLS still applies to its own updates.
-- ---------------------------------------------------------------------------
create or replace function public.student_resumes_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.user_id is distinct from auth.uid() and auth.uid() is not null then
      raise exception 'user_id must be the signed-in user' using errcode = '42501';
    end if;
    if (select count(*) from public.student_resumes where user_id = new.user_id) >= 10 then
      raise exception 'You can keep at most 10 resumes. Delete one first.' using errcode = 'check_violation';
    end if;
    if not exists (select 1 from public.student_resumes where user_id = new.user_id) then
      -- Your first resume is your default, so "which one will be used" always has an answer.
      new.is_default := true;
    elsif new.is_default then
      update public.student_resumes set is_default = false
        where user_id = new.user_id and is_default;
    end if;
  elsif tg_op = 'UPDATE' then
    if new.user_id is distinct from old.user_id then
      raise exception 'Resume ownership cannot be changed' using errcode = '42501';
    end if;
    if new.kind is distinct from old.kind then
      raise exception 'A resume cannot switch between builder and external' using errcode = 'check_violation';
    end if;
    if new.is_default and not old.is_default then
      update public.student_resumes set is_default = false
        where user_id = new.user_id and is_default and id <> new.id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists student_resumes_guard_trg on public.student_resumes;
create trigger student_resumes_guard_trg before insert or update on public.student_resumes
  for each row execute function public.student_resumes_guard();

-- When the default is deleted, the most recently edited remaining resume takes over.
create or replace function public.student_resumes_after_delete()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.is_default then
    update public.student_resumes set is_default = true
      where id = (
        select id from public.student_resumes
        where user_id = old.user_id
        order by updated_at desc limit 1
      );
  end if;
  return old;
end;
$$;

drop trigger if exists student_resumes_after_delete_trg on public.student_resumes;
create trigger student_resumes_after_delete_trg after delete on public.student_resumes
  for each row execute function public.student_resumes_after_delete();

-- Nothing is reachable until 002 grants it. Make that explicit.
revoke all on public.student_resumes from anon, authenticated;
