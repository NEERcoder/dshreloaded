# JAVLIN dual-mode internship applications — manual Supabase SQL

**Nothing here has been run against any database.** Review each file and run it yourself in the SQL
Editor — staging first. Repository migrations 001–022 were inspected for dependencies, but neither this
SQL bundle nor a local PostgreSQL/PGlite migration test has been executed.

## Execution order

| Step | File | Purpose | Reversible? |
|---|---|---|---|
| 0 | `prerequisite_resume_tables/001_resume_schema.sql`, `002_resume_rls_policies.sql` | `student_resumes` (the Resume Builder tables). **Skip if already applied.** | See the rollback note in each prerequisite file; rollback deletes saved resumes. |
| 1 | `migrations/034_internship_application_modes.sql` | `opportunities.application_mode` (`external`\|`javlin`, default `external`) + guard trigger | column drop loses mode choices |
| 2 | `migrations/035_internship_questions.sql` | `internship_questions` + atomic admin RPC `admin_replace_internship_questions` | drops question config |
| 3 | `migrations/036_internship_applications.sql` | `internship_applications` (+ history), immutability trigger, student RPCs `get_internship_application_form`, `submit_internship_application`, `withdraw_internship_application` | **drops all applications** |
| 4 | `migrations/037_application_security.sql` | RLS policies, grants, admin RPCs (`admin_set_application_status`, `admin_internship_application_stats`, `admin_list_internship_applications`) | policies/functions only; no data loss |
| 5 | `migrations/038_application_export_support.sql` | `admin_export_internship_applications` (admin-checked keyset pages for the export) | no data loss |
| 6 | `tests/staging_verification.sql` | **Read-only** checks; every row should say `OK` | – |
| 7 | `tests/two_account_rls_test.sql` | Rolled-back two-student + admin + anon test. Replace the three UUIDs first. | leaves no data |

Run 034 → 038 in one sitting, then deploy the frontend. Each file has preflight checks that abort with a clear
message if a dependency is missing, uses `if not exists`/`create or replace` where safe, and drops nothing that already existed.

Do **not** run `superseded/*` (first-generation Quick Apply log; replaced by this system).

## Dependencies on existing objects
`public.opportunities` (incl. `application_url`, `status`, `deadline`; `deadline_at` optional), `public.is_admin()`,
`public.set_updated_at()`, `public.admin_users`, `public.profiles`, `public.colleges`, `public.profile_contacts`
(migration 011), `public.student_resumes` (step 0), `auth.users`.

## Design decisions you should know about
* **Default `external`:** every existing internship keeps today's behaviour until an admin switches it.
* **Trigger, not CHECK, for "external needs an https URL":** legacy rows with no/`http` URL remain editable; the rule applies on insert and when the mode/URL changes.
* **No outbound-click counter.** Mode A records nothing, by design; "outbound clicks" would need anonymous writes. Not implemented.
* **One active application per student per internship** (partial unique index). Withdrawing frees the slot: the student may re-apply and the withdrawn row is kept. Retries use `client_request_id` (idempotent).
* **Snapshots are immutable for everyone**, including admins and the table owner (trigger). Status is changeable only by RPC.
* **`internship_id` is `ON DELETE RESTRICT`**: an internship with applications cannot be deleted (close it instead). Deleting a *student's* account cascades to their applications.
* **Applicant snapshot** = name, email (auth), college, course, year of study, graduation year, and phone **only if the student ticked consent**. No gender/Instagram/other profile fields.
* **Admins read applications through RLS/RPCs using the existing `admin_users` model.** No recruiter role was created.
* The earlier `internship_resume_applications` table is neither read, written nor altered.

## Manual Supabase configuration
None. No new environment variables, Storage bucket, Edge Function or extension. Generated PDFs/ZIPs/XLSX are produced in the admin's browser and never stored.

## What was and wasn't verified
* Reviewed locally: migration dependencies and application/resume access patterns were inspected against repository migrations 001–022. Static application checks covered client-side validation, routing-mode decisions, export behavior, and SQL invariants; they do not execute SQL or verify database authorization.
* **Not** verified: SQL execution, RLS behavior, PostgREST request handling, GoTrue/JWT claims, real concurrent sessions, Supabase's default privileges, or extensions. Run both files in `tests/` on staging and confirm their expected output before deployment.

## Rollback
`rollback/999_rollback_dual_mode.sql` (drops only the objects created by 034–038; irreversible for the data they hold — export first).
Per-file rollback snippets are also at the bottom of each migration.
