-- 002_resume_rls_policies.sql
-- RLS, policies and column-level grants for public.student_resumes.
--
-- STATUS: PROPOSED — NOT APPLIED. RUN ORDER: 2 of 2. Requires 001.
--
-- WHO CAN DO WHAT
--   anonymous        nothing. No grant, no policy.
--   signed-in student  read / create / edit / delete THEIR OWN rows only
--                      (user_id = auth.uid()).
--   admin            nothing. Resumes carry phone and email, which JAVLIN keeps
--                      private (see 023/029 profile privacy). Admins have no
--                      read policy here on purpose; see README for how to add
--                      one if moderation ever needs it.
--   recruiter        NOT APPLICABLE. JAVLIN has no recruiter or employer role
--                      and no table linking an employer to a student (the only
--                      privileged role is public.admin_users). No policy is
--                      invented. The employer sees what the student chooses to
--                      share via the official application link.
--
-- COLUMN GRANTS: user_id is insertable (policy forces it to auth.uid()) but is
-- NOT in the update list, and the guard trigger from 001 rejects a change anyway.
-- `kind` is likewise fixed after creation. This changes no existing policy.

do $$
begin
  if to_regclass('public.student_resumes') is null then
    raise exception 'Preflight failed: run 001_resume_schema.sql first.';
  end if;
end $$;

alter table public.student_resumes enable row level security;

drop policy if exists "Students can read their own resumes" on public.student_resumes;
create policy "Students can read their own resumes"
  on public.student_resumes for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Students can create their own resumes" on public.student_resumes;
create policy "Students can create their own resumes"
  on public.student_resumes for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Students can update their own resumes" on public.student_resumes;
create policy "Students can update their own resumes"
  on public.student_resumes for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Students can delete their own resumes" on public.student_resumes;
create policy "Students can delete their own resumes"
  on public.student_resumes for delete to authenticated
  using (user_id = auth.uid());

revoke all on public.student_resumes from anon, authenticated;
grant select on public.student_resumes to authenticated;
grant insert (user_id, title, kind, template, content, external_provider, external_url, is_default)
  on public.student_resumes to authenticated;
grant update (title, template, content, external_provider, external_url, is_default)
  on public.student_resumes to authenticated;
grant delete on public.student_resumes to authenticated;
