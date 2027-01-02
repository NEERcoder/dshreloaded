# JAVLIN privacy release checks

The notice is a draft for review. Keep this change on the review branch until the owner has addressed the release blockers. Do not use real students, private screenshots, production uploads or live database changes to exercise these tests.

## Before publishing

1. Replace the exposed Google OAuth client secret in Google Cloud. Put the replacement in the backend secret store, verify a controlled Drive upload and read with an authorised test account, and disable the old secret. Review recent access. Keep credentials and tokens out of browser builds, chat, captures and logs. See [Drive and recovery](DRIVE_AND_RECOVERY.md).
2. Confirm backups cover the database and file contents. Rehearse restoration into a separate test environment, record the time and verify file access controls. Check the Drive archive separately.
3. Nirpendra Singh operates JAVLIN personally and acts as grievance officer. Use hello@javlin.space and aim to reply within 48 hours. No street address is published at present. Confirm applicable notice and address requirements, legal grounds, hosting regions, international transfers, log and backup retention with a qualified reviewer. Review the draft terms alongside the notice.
4. Confirm the mailbox is monitored, including weekends. Signup requires an age declaration for both phone and email. It does not independently verify age or check pre-existing accounts. Investigate reports of accounts belonging to minors privately.
5. Check that only the named recipient receives the minimum required information after consent. The browser checkboxes are not a server-side consent ledger. Do not transfer historical entries to organisers without a valid basis and evidence of permission. Do not sell data, use recordings to train AI or share details for unrelated marketing without permission.

## Manual retention review

Review due items daily using restricted admin access. Use confirmed end timestamps and record the time zone. Escalate missing dates, rescheduled events and ambiguous cases to the owner. Do not publish student details in an issue, spreadsheet or log. Test the process with synthetic data before release.

| Category | Rule | Owner verification |
| --- | --- | --- |
| Event answers and event documents | 15 days after the event ends | Check event ID and end time. Remove the correct private event-docs objects and copies through Storage, then remove matching answers and references. Verify other tickets and check-in records remain usable. |
| Temporary team messages | 15 days after the competition ends | Confirm team and competition IDs and the actual end time. Remove only team conversations due for cleanup, including related previews and alerts. Closing a chat only limits access. |
| Direct messages | Indefinite, no timed expiry | Exclude one-to-one messages from every timed cleanup. Review account and connection deletion consequences separately. |
| Assessment photos, audio and video | 15 days from original reservation | Verify the existing Drive purge including pending uploads, failed deletions and retries. An expired link alone does not prove deletion. |
| Saved résumés | Until deletion or account closure | Check stored documents, references and linked files. Review any separately submitted application copies on their own basis. |
| Results and certificate records | While verification remains necessary | Review the continuing need and retain only the evidence required. |

Check just before and after deadlines on test copies. Verify removal from storage and records, document failures, retry and record completion. Reapply deletions if restoring a backup. The schedule adds no automated jobs or changes to the database.

## Process a deletion request

1. In Settings, **Request account deletion** prepares an email or lets the person copy a template. The request reaches the operator only when sent. The website cannot confirm receipt or start an automatic countdown.
2. Monitor hello@javlin.space. Record the receipt time, case reference, owner and 30-day target privately. Acknowledge within 48 hours. Avoid recording personal information in public tickets or logs.
3. Confirm account ownership through a secure channel tied to the account. A sender address alone is insufficient. Never request passwords, one-time codes or private ticket codes. For phone-only accounts, agree on a secure verification route first.
4. Review the scope, connected records and lawful exceptions, including uploaded files, pending competitions and verification records. Check retention and cascade effects on other participants. Preserve only what is needed and explain the basis and duration to the requester. Revoke access and handle data removal through authorised controls once verified.
5. Verify the result across the account, storage, search and relevant providers. Record any exceptions and confirm completion to the requester. Aim for 30 days from the original request. Follow up on delays.

## Check the browser flow

1. In a fresh browser, open Privacy. Read the seven sections and the pending review notice. Tab to the buttons, use Space to choose Decline, then reload Settings. The choice should persist. No Google Analytics requests should occur on Events.
2. Allow analytics on the Privacy page. In the isolated browser test a local stand-in receives one public section name. Visit Tickets, Dashboard or Messages and check the measurement frame is absent. Declining in Settings must stop future counts. Notification permission is separate.
3. In the offline test, submit an event registration twice, interrupt the response, and choose Check ticket. The page should recover the single ticket. Expect one upload and one confirmation signal. Reopening the ticket must not send another confirmation. The signal must exclude the attendee, answers, filename, event ID, QR token, search and referring address.
4. Recheck the draft at 320, 360, 768 and 1280 pixels. The controls should be at least 44 pixels tall, and opening all seven topics should cause no horizontal scrolling. The text should also be available without JavaScript.

## What the checks can prove

The isolated launch workflow builds from public fixtures, checks generated files for unexpected startup scripts and common server credential formats, then runs the consent and ticket flows in Chrome with a local substitute for the Google tag. The static checks do not cover all secret formats, repository history or settings injected by the host. Never copy actual keys into a test.

The real Google tag is restricted to the production origin. After an authorised release, verify the consent states and actual requests with a test account. Confirm the correct Google Analytics property receives event_registration_complete in Realtime and mark it as a key event if desired. Check automatic measurement, retention and advertising settings. Confirm no host-side tag or previous Tag Manager rule double-counts visits. The Google script runs inside a restricted frame and may be blocked. If it fails, keep the isolation and leave analytics off while investigating.

Use the admin event roster for exact registration totals. Opt-outs, blockers and interrupted navigation can reduce counts. Temporary identifiers do not represent unique students. External Tally organiser submissions require independent verification in the form owner's account.
