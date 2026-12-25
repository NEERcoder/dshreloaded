# JAVLIN Assessments

## Launch a quiz

Open [Assessments in admin](https://javlin.space/admin/assessments) with an existing JAVLIN administrator account. Pick a published competition with a saved round or an internship that accepts JAVLIN applications. Eligible solo registrants, team captains and internship applicants see assessments through their dashboard and [My assessments](https://javlin.space/assessments). Invitations can be restricted to registered or qualified round entries, or to shortlisted applicants.

Use **Questions** to import a numbered text PDF, DOCX, TXT, spreadsheet or pasted text. Word, Excel and CSV starter files are included. Check option order, keys, duplicates and explanations in preview before publishing. Only text PDFs and the first worksheet are supported. Use manual entry for scanned material or complex layouts. A published paper is locked.

Under **Rules**, choose **Local checks only** for a quiz without retained media. This still requires age confirmation, consent, camera, microphone and a supported browser. Photos, audio samples and recorded interviews require working Drive storage. The start window controls admission. Even a last-minute entrant receives the full duration. The timer continues through network outages. A draft that reaches the server too late cannot count.

In **Review attempts**, mark written responses and recorded interviews. Review flagged events manually. Two sustained desktop visibility departures can submit an attempt. Touch device interruptions, movement and noise are review signals only. Browser events are approximate and cannot prove use of another app. A technical failure can result in an incomplete attempt. Use an appeal, an accessible alternative or a replacement assessment as appropriate. Do not infer cheating or hiring suitability from face or motion data.

Release waits for the start window to close, all attempts to finish, manual grading and incident review. A qualified or not-selected competition decision updates its linked round. An internship application is updated only through a separate explicit admin decision. The interface displays assessment updates in the dashboard and notifications page.

## Private Google Drive setup

The Google Drive connector in chat is separate from JAVLIN's server. The project owner can configure offline access once. Never send credentials in chat or put them in version control or browser build variables.

1. In [Google Cloud](https://console.cloud.google.com/apis/library/drive.googleapis.com), select an owner-controlled project and enable the Google Drive API. Configure the Google Auth Platform audience and consent screen. Use a dedicated account with multifactor authentication where possible.
2. Create a Web application OAuth client. For a one-time setup using Google's [OAuth 2.0 Playground](https://developers.google.com/oauthplayground/), register `https://developers.google.com/oauthplayground` as an authorised redirect URI.
3. In the Playground settings, choose **Use your own OAuth credentials**, offline access and a consent prompt. Use your own client ID and secret. Request only `https://www.googleapis.com/auth/drive.file`, authorise with the storage owner's account and exchange the code for tokens. Keep the refresh token private. Remove the Playground redirect from the client after setup. External OAuth apps in testing can issue refresh tokens that expire in seven days. Confirm the app's publishing status and Google verification requirements before relying on long-term uploads.
4. In [Supabase Edge Function Secrets](https://supabase.com/dashboard/project/impbwhaigoqjtxzyqvct/functions/secrets), store `DRIVE_CLIENT_ID`, `DRIVE_CLIENT_SECRET` and `DRIVE_REFRESH_TOKEN`. Use the refresh token, never a short-lived access token. No credentials belong in the frontend.
5. On **javlin.space**, open admin assessments and press **Check Drive**. This checks authorisation and finds or creates the private **JAVLIN Assessments** folder. Keep that folder and all descendants unshared. A successful folder check does not prove playback or removal. Validate a short non-student recording, admin playback and cleanup before enabling high-stakes recording.

The media service forwards bounded files over HTTPS to Drive. Uploaded file names include the candidate, unique attempt and slot. Application callers cannot choose a Drive path or file ID. The server verifies each user's JWT, and reading a recording also requires an admin check. The cleanup endpoint requires a separate scheduler credential. The database denies playback after 15 days. The cleanup job runs every five minutes in batches of 50 and retries expired entries. If credentials are revoked or Drive is unavailable, physical deletion may be delayed. Monitor failed jobs and expired media counts, restore access promptly and verify deletion in Drive. Never manually duplicate evidence outside the retention policy.

If Drive access is compromised, revoke the app grant, secure the Google account, rotate credentials, inspect sharing and affected media, suspend monitored starts and review notification obligations. Obtain legal and accessibility review of the monitoring policy for recruitment and prize competitions.

## Engineering checks

Run `npm run test:assessments`, `npm run test:ux`, `npm run security:check` and `npm run build`. The assessment tests use an isolated PGlite database. Production uses the Supabase project identified in the scheduling migration. The media endpoint performs its own Auth verification and checks the private scheduler token for cleanup. Preserve that verification when deploying the function with gateway JWT verification disabled.

The pinned MediaPipe worker and WebAssembly binaries are built locally at prebuild. The [Face Landmarker model](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) is bundled under public/exam-model. The browser runs it only during equipment checks and monitored attempts. No cloud AI API is used.
