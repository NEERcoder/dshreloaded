# JAVLIN privacy release checks

The notice is a draft for review. Keep this change on the review branch until the owner has addressed the release blockers. Do not use real students, private screenshots, production uploads or live database changes to exercise these tests.

## Before publishing

1. Replace the exposed Google OAuth client secret in Google Cloud. Put the replacement in the backend secret store, verify a controlled Drive upload and read with an authorised test account, and disable the old secret. Review recent access. Keep credentials and tokens out of browser builds, chat, captures and logs. See [Drive and recovery](DRIVE_AND_RECOVERY.md).
2. Confirm backups cover the database and file contents. Rehearse restoration into a separate test environment, record the time and verify file access controls. Check the Drive archive separately.
3. Have the operator confirm its legal name, address, grievance contact, legal grounds, rules for minors, hosting locations and transfers. Verify that hello@javlin.space is monitored. Review the draft terms and privacy notice together.
4. Approve the schedule below before promising automatic removal. A policy duration alone does not delete a file or record. No cleanup job for these three categories was added in this change.

| Data | Owner's limit | Starting point still needed | Evidence to collect on a test copy |
| --- | --- | --- | --- |
| Event answers | 15 days | Submission, event end or another timestamp | Answers expire while any required ticket and check-in records still work. |
| Uploaded documents | 15 days | Upload, application decision or another timestamp | Check storage objects as well as links, references and duplicates. Confirm which uploads are covered. |
| Direct messages | 15 days | Message sent, conversation closed or another timestamp | Check both participants, previews and notifications. Clarify team chat separately. |

For each category, test just before and after expiry, failed deletion and retry. Confirm how backups and restored copies age out. Review the separate 15-day assessment media expiry by checking actual Drive cleanup, including failed deletions. Do not infer cleanup from an expired link.

## Check the browser flow

1. In a fresh browser, open Privacy. Read the seven sections and the pending review notice. Tab to the buttons, use Space to choose Decline, then reload Settings. The choice should persist. No Google Analytics requests should occur on Events.
2. Allow analytics on the Privacy page. In the isolated browser test a local stand-in receives one public section name. Visit Tickets, Dashboard or Messages and check the measurement frame is absent. Declining in Settings must stop future counts. Notification permission is separate.
3. In the offline test, submit an event registration twice, interrupt the response, and choose Check ticket. The page should recover the single ticket. Expect one upload and one confirmation signal. Reopening the ticket must not send another confirmation. The signal must exclude the attendee, answers, filename, event ID, QR token, search and referring address.
4. Recheck the draft at 320, 360, 768 and 1280 pixels. The controls should be at least 44 pixels tall, and opening all seven topics should cause no horizontal scrolling. The text should also be available without JavaScript.

## What the checks can prove

The isolated launch workflow builds from public fixtures, checks generated files for unexpected startup scripts and common server credential formats, then runs the consent and ticket flows in Chrome with a local substitute for the Google tag. The static checks do not cover all secret formats, repository history or settings injected by the host. Never copy actual keys into a test.

The real Google tag is restricted to the production origin. After an authorised release, verify the consent states and actual requests with a test account. Confirm the correct Google Analytics property receives event_registration_complete in Realtime and mark it as a key event if desired. Check automatic measurement, retention and advertising settings. Confirm no host-side tag or previous Tag Manager rule double-counts visits. The Google script runs inside a restricted frame and may be blocked. If it fails, keep the isolation and leave analytics off while investigating.

Use the admin event roster for exact registration totals. Opt-outs, blockers and interrupted navigation can reduce counts. Temporary identifiers do not represent unique students. External Tally organiser submissions require independent verification in the form owner's account.
