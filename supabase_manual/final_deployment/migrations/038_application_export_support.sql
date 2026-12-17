-- 038_application_export_support.sql
-- Server-side admin check + keyset pagination for the Excel/ZIP export.
--
-- STATUS: PROPOSED — NOT APPLIED. RUN ORDER: after 037.
--
-- WHY AN RPC FOR THE EXPORT
--   The export is generated in the admin's browser (no file is ever stored), but the DATA
--   comes from this function, which verifies is_admin() on every call. A non-admin who
--   calls it directly gets an error and no rows, whatever the UI shows.
--
-- WHY KEYSET PAGINATION
--   The browser pulls at most 100 applications per call, ordered by (submitted_at, id),
--   and continues "after" the last row it saw. That stays correct while new
--   applications arrive and avoids OFFSET scans, so a large internship is processed in
--   small batches instead of one unbounded query.
--
-- NO STORAGE: no bucket, no temp table, no file. Nothing here persists an export.

do $$
begin
  if to_regclass('public.internship_applications') is null then raise exception 'Preflight failed: run 036/037 first.'; end if;
end $$;

create or replace function public.admin_export_internship_applications(
  p_internship_id uuid,
  p_after_submitted_at timestamptz default null,
  p_after_id uuid default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  lim int := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'Admin access required' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t."submittedAt", t.id) from (
      select a.id, a.internship_id as "internshipId", a.internship_title as "internshipTitle", a.organization,
             a.status, a.submitted_at as "submittedAt", a.status_updated_at as "statusUpdatedAt",
             a.resume_type as "resumeType", a.resume_title as "resumeTitle", a.external_resume_url as "externalResumeUrl",
             a.applicant_snapshot as "applicant", a.resume_snapshot as "resume", a.qa_snapshot as "qa"
      from public.internship_applications a
      where a.internship_id = p_internship_id
        and (p_after_submitted_at is null or (a.submitted_at, a.id) > (p_after_submitted_at, coalesce(p_after_id, '00000000-0000-0000-0000-000000000000'::uuid)))
      order by a.submitted_at, a.id
      limit lim
    ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.admin_export_internship_applications(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.admin_export_internship_applications(uuid, timestamptz, uuid, integer) to authenticated;

-- ROLLBACK (manual; no data loss):
--   drop function if exists public.admin_export_internship_applications(uuid, timestamptz, uuid, integer);
