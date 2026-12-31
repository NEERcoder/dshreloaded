# JAVLIN owner checks before release

Treat the exposed Google OAuth client secret as compromised. Keep credentials in the provider dashboards. Keep values, links containing tokens, raw logs and screenshots out of chat, Git, test data and issue trackers.

## Replace the Drive credential now

1. Open [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients) in the JAVLIN project. Select the web client that the assessment service uses. Add a new secret on the same client. If the console only offers a reset, plan for a brief interruption to recording uploads and reset it. If misuse is suspected, disable the old credential immediately.
2. Open Supabase → Edge Functions → Secrets. Replace only `DRIVE_CLIENT_SECRET` with the new value. If another service uses this client, update that service's server-side secret too. Never put it in a Vite variable. Keeping the same client ID normally preserves the existing refresh grant.
3. In the admin assessment controls, use **Check Drive**. Disable the old secret in Google Cloud immediately if still active. Repeat the check with the old secret disabled. Remove the old secret once confirmed and check OAuth activity for unexpected use. If the check fails, keep the old secret disabled. Confirm the correct project and client, and renew the grant if needed.
4. If a token or grant may also have leaked, revoke that grant and reauthorise using the limited Drive scope in [assessment setup](../ASSESSMENTS.md). Remove the temporary Playground redirect. Verify offline access and the consent screen publishing status.
5. Before allowing real attempts, test one synthetic clip and still on a private staging account. Verify admin playback, denial to an unrelated account and scheduled deletion. **Check Drive** alone only tests the connection and folder. Record the date and outcome, never the credentials.

## Establish a recovery point

A database backup includes references to uploads. Restoring just that backup leaves the file contents missing. The following steps require the owner and an isolated recovery environment. This change does not configure backup jobs.

- Confirm the latest successful daily backup in Supabase, its retention and the oldest restorable time. Verify what your plan includes and which schemas, roles, grants and extensions the restore covers. If daily backups are unavailable, arrange a supported scheduled export. Keep an encrypted copy in a separately controlled location with recovery keys held separately. Alert the owner on failed or missing backups.
- Inventory Storage buckets, including private `event-docs`. Arrange an independent encrypted copy of object bytes and paths for the same recovery point. Record counts, checksums and policy versions in a restricted manifest. Never make a bucket public for recovery.
- Treat assessment media in Google Drive separately. Confirm access, retention and scheduled deletion. Exclude recordings and images from long-lived archives. Any recovery copies must meet the same 15-day limit from original collection, including trash and versions. If expiry cannot be guaranteed, do not copy them. Document that lost recordings would then be unrecoverable.
- Keep secret recovery instructions in the owner’s password manager. Never put active credentials alongside a backup.

## Rehearse in isolation

Run this before launch, monthly thereafter and after changes to backup tooling. Use a separate restricted project or offline environment. Disable external mail, push, webhooks, schedulers, Drive and production credentials before restoring. Preserve privacy and apply deletions since the backup before enabling access.

1. Record start time and backup timestamp. Restore the database and object files into the isolated destination using the provider's documented recovery process. Check schema versions, policies, counts and file checksums.
2. Use synthetic accounts to check that one registrant can see their ticket, a different student cannot see it or its uploads, and an admin can open the correct answers and file. A previously checked-in QR must still be rejected. Confirm that the recovery process does not send notifications.
3. Record time until usable, age of recovered data, missing objects and failures. Keep evidence free of personal data. Restrict access to any failed restore. Remove the test copy when review is complete. Repeat after fixes before declaring recovery verified.

## Offline check in this branch

With the existing locked dependencies installed, run `node scripts/event-test.mjs`. It creates a temporary PGlite database, registers and checks in a fictional attendee, takes a snapshot, closes the first database and restores to a new one. It compares form answers and check-in state and rejects QR reuse. The reported time covers the local reload and assertions only. The test has no way to verify hosted backups, Storage contents, Drive recovery or real-world recovery duration.
