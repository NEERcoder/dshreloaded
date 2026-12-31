# Recording recovery rollout

The SQL and code changes work together. Running the SQL alone leaves the old upload handler in place. The update cannot reconstruct deleted files, infer old file IDs from names or recover bytes that never reached Drive.

## Owner release order

1. Replace the exposed Google client secret and disable the old one. Follow [the credential and backup checks](DRIVE_AND_RECOVERY.md). Verify a recent database and private file backup in isolation. Keep the assessment folder private.
2. Try this release first on an isolated staging project and Drive folder with synthetic accounts. Confirm the existing assessment schema through migration 031, the admin role table and the scheduled purge. Use the correct project for the cleanup URL. Never point staging at the production function.
3. Have the database owner review [the migration](../../supabase/migrations/20261231090000_assessment_upload_recovery.sql). Compare the current assessment_media function with migration 031 for any custom edits. Apply the new SQL once as a single transaction, using your migration runner or the Supabase SQL Editor. Do not rerun the older migrations. The new SQL adds two nullable columns and updates the service-only function. It leaves existing completed files and expiry dates intact.
4. Once the SQL succeeds, deploy the matching [assessment-media function](../../supabase/functions/assessment-media/index.ts) with its existing server secrets and authentication configuration. Then release the admin UI. Avoid active exams during the handover. No new Google scopes or scheduler are required.
5. In Admin → Assessments, run **Check Drive**. Use a fictitious test participant to save a still and a short clip. Confirm that the admin can play them, another student cannot and retries produce one file per slot. Verify deletion of expired test uploads in staging. Credential checks alone cannot prove upload, playback or cleanup.
6. Repeat this sequence for production only after the staging checks pass. In an incident, suspend monitored starts and keep the purge running. The admin UI can roll back independently. Keep the new database function and pending columns while any upload might still need recovery or expiry. Rolling back the upload handler brings back the original data-loss risk.

## If a recording looks missing

Open **Admin → Assessments → Review attempts → candidate → Check pending uploads**. The server checks only the pending Drive IDs for that attempt. It checks metadata without fetching the recording itself. Only files with a matching ID, byte count and type that are still available can become visible. The reviewer can then choose **View**. Recovery does not submit, grade or extend an attempt.

If a file remains unconfirmed, let the upload finish and check again. Check Drive authorisation and admin access if a provider error persists. Reopening the attempt refreshes the confirmed list. Keep any disputed decision under manual review. Never treat missing media alone as evidence of misconduct.

Recovery works only for uploads tracked by the new handler. Evidence expires 15 days from the original reservation. Both pending and completed files remain eligible for the existing cleanup job. Loss of Drive access can delay physical deletion.

## Offline verification

With the locked dependencies installed, run `node --test --test-concurrency=1 scripts/assessment.test.mjs scripts/media-edge.test.mjs` from the repository root. The tests use isolated PostgreSQL and simulated Drive responses, including lost replies and duplicate upload IDs. The browser suite uses a fixture-only build. The tests do not access hosted student records.
