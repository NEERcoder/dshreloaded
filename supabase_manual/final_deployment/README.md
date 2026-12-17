# JAVLIN final Supabase deployment package

This package contains the manually reviewed resume, internship application, question,
RLS, status, export, verification, and rollback SQL required by the implemented
frontend. Nothing in this directory has been executed.

## Prerequisites

Before running SQL:

1. Confirm the target is the intended Supabase production project.
2. Confirm a recoverable database backup or point-in-time recovery is available.
3. Export existing applications and application-mode choices if they may need recovery.
4. Use the Supabase SQL Editor as a database role that owns the public schema.
5. Do not run `audit-proposed/003_student_activity.sql`.

Existing dependencies that must be present:

- `public.opportunities.application_url`
- `public.opportunities.status`
- `public.opportunities.category`
- `public.opportunities.deadline`
- `public.profiles`
- `public.colleges`
- `public.profile_contacts`
- `public.admin_users`
- `public.is_admin()`
- `public.set_updated_at()`
- `auth.users`

Migration 036 additionally supports an optional `public.opportunities.deadline_at`
column. It is not required by the migration and is read through `to_jsonb`.

## Execution order

Run each file once, in this exact order:

1. `prerequisites/001_resume_schema.sql`
2. `prerequisites/002_resume_rls_policies.sql`
3. `migrations/034_internship_application_modes.sql`
4. `migrations/035_internship_questions.sql`
5. `migrations/036_internship_applications.sql`
6. `migrations/037_application_security.sql`
7. `migrations/038_application_export_support.sql`

Run only after the migration files succeed:

8. `tests/staging_verification.sql`

For a staging database only, edit the three placeholder UUIDs in
`tests/two_account_rls_test.sql`, then run it. It creates test rows inside a
transaction and rolls them back. Do not run it in production.

## Existing-state handling

- Resume 001 is resumable if `student_resumes` partially exists; 002 applies RLS.
- Existing internship rows default to `application_mode = 'external'`.
- Existing URLs and internship records are preserved.
- Migration 035 does not alter existing application snapshots.
- Migration 036 does not read or modify the earlier `internship_resume_applications`
  table.
- No migration drops existing tables or existing student/application data.

## Verification

After execution, `tests/staging_verification.sql` should report `OK` for all
structural checks. The first list of policies should contain the owner-scoped
student/application policies and the existing admin authorization policies.
The anon function-execution query should return no rows.

## Rollback

`rollback/999_rollback_dual_mode.sql` removes the objects added by migrations
034 through 038. It does not remove `student_resumes`.

Rollback is data-destructive for internship applications, snapshots, status
history, and question configuration. Export application data first. Rollback
order is already reverse-ordered in the file.
