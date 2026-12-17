-- rollback/999_rollback_dual_mode.sql
-- OPTIONAL. Removes ONLY what migrations 034–038 created. NOT part of the run order.
--
-- IRREVERSIBLE: deletes every internship application, its snapshots and status history, every configured
-- question, and every admin's application-mode choice (all internships fall back to "external" behaviour,
-- i.e. the pre-existing behaviour). EXPORT FIRST (Admin → Applications → Download ZIP for each internship).
-- It touches no pre-existing table, policy, function or grant, and does NOT drop public.student_resumes.
-- Soft alternative that loses nothing: set the affected internships back to "Apply on Company Website" in
-- the admin form; their applications stay stored.

-- 038
drop function if exists public.admin_export_internship_applications(uuid, timestamptz, uuid, integer);
-- 037
drop function if exists public.admin_list_internship_applications(uuid, text, text, boolean, integer, integer);
drop function if exists public.admin_internship_application_stats();
drop function if exists public.admin_set_application_status(uuid, text, text);
-- 036
drop function if exists public.withdraw_internship_application(uuid);
drop function if exists public.submit_internship_application(uuid, uuid, jsonb, boolean, uuid);
drop function if exists public.get_internship_application_form(uuid);
drop function if exists public.validate_internship_answer(public.internship_questions, jsonb);
drop function if exists public.internship_accepts_applications(public.opportunities);
drop table if exists public.internship_application_status_history;
drop table if exists public.internship_applications;
drop function if exists public.internship_applications_guard();
-- 035
drop function if exists public.admin_replace_internship_questions(uuid, jsonb);
drop table if exists public.internship_questions;
drop function if exists public.internship_questions_guard();
drop function if exists public.is_valid_question_options(jsonb);
-- 034
drop trigger if exists opportunities_application_mode_guard_trg on public.opportunities;
drop function if exists public.opportunities_application_mode_guard();
alter table public.opportunities drop constraint if exists opportunities_application_mode_check;
alter table public.opportunities drop column if exists application_mode;
