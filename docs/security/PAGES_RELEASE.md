# JAVLIN release and rollback

**Hold for owner verification.** The offline workflow can qualify code for review. It cannot certify a hosted database, authorise a release or restore a backup. These checks use Node 22 and the existing lockfile. They have no deployment credentials.

## Record the recovery point

At review time the current successful deployment on Cloudflare Pages project `dshreloadedjj` was `9c40b2f7-b5ee-4560-970d-4dd209c9c0e3`, built from `main` at `a228e2e33671f31b4e779e8f340666763f8848bf`. This identifies the deployed files. It does not certify their behaviour or their suitability for a future rollback.

Before each release, confirm the current successful production deployment in Cloudflare Pages. Record the ID, commit, time, owner and result of the baseline command below in the private change record. Stop if it fails or the current deployment has changed. Review compatibility with the database, Edge Functions and privacy choices before selecting a return point. The older release loads analytics automatically and lacks the new privacy controls. Prefer a corrected build retaining consent. Avoid restoring automatic tracking after consent controls go live.

```sh
node scripts/release-check.mjs baseline
```

## Check staging in isolation

1. Resolve the [credential and backup checks](DRIVE_AND_RECOVERY.md) and the [privacy release checks](PRIVACY_RELEASE.md). Include restoration of file bytes as well as database rows. Agree on retention start times and verify cleanup in isolation. Assign an owner to monitor errors and stop the rollout.
2. Use a separate Supabase test project with synthetic accounts. Keep real participant media, external email, push, scheduled jobs, production secrets and production webhooks out of staging. Verify authentication redirects and use a separate test Drive location. The owner must review and apply any SQL. The [recording recovery instructions](RECORDING_RECOVERY.md) describe the only new migration in this review and the matching function. Check the send-push-notification function separately with a test provider.
3. In the Pages preview environment only, set `JAVLIN_STAGING_SUPABASE_HOST` and `JAVLIN_PRODUCTION_SUPABASE_HOST` to the independently confirmed project hostnames. Use the standard 20-character project reference followed by `.supabase.co`, without scheme or slash. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the staging HTTPS address and its publishable or anonymous key. Never use a server key. The build checks the declared hosts and URL before public reads. It cannot prove which project an operator meant, inspect live grants or check external integrations.
4. Use an approved staging deployment. Keep it access-controlled. The checks below take only the immutable eight-character Pages deployment hostname. If access controls return a sign-in redirect, the check stops. Keep the protection in place and verify from an authorised environment. Use the actual deployment commit, including a merge commit if applicable.
5. Verify sign-in and reset with a test mailbox. Use two students and an admin. Check ticket issuance, lost-response recovery, one check-in, rejection of reuse and a denied cross-account read. In Admin, open **Registrations and form responses** and check answers and the test attachment. Check messages, private profiles and consent. Verify one synthetic assessment still and clip, admin playback and expiry. Test phone and desktop, keyboard navigation, Back, refresh and a slow connection. Use the [staging plan](STAGING_TEST_PLAN.md) for additional permission checks. Never run a load test on production.

```sh
node scripts/release-check.mjs "https://${PREVIEW_ID}.dshreloadedjj.pages.dev" "$STAGING_COMMIT"
```

## Verify and decide

Only after owner approval, recheck the recorded baseline and release the verified code. Cloudflare Pages builds `main` with `npm run build` and serves `dist`. Check the exact production commit and deployment ID in Pages. Do not release database or function changes by merging frontend code alone.

```sh
node scripts/release-check.mjs https://javlin.space "$PRODUCTION_COMMIT"
```

The checker makes anonymous GET requests for static pages, the sitemap and application assets. It never runs page scripts, follows redirects, signs in, or writes to Cloudflare or Supabase. It stops at a failed check with a nonzero exit. It covers release markers, private cache and indexing headers, missing chunks and incorrect fallback pages. Check real app errors, availability and the main flows separately. Record the result and time. Do not treat success as proof of authentication, database health or payment processing.

- **Stop immediately** for exposed private data, duplicate tickets, loss of answers or missing media. Pause the affected flow through the existing operational controls, preserve sanitised evidence and notify the responsible owner. Keep scheduled expiry active. A Pages rollback cannot revoke a credential or recover a record.
- **Hold** for a timeout or mixed version. Confirm that Pages finished deploying the intended revision. Repeat once from a clean session. Check access controls and network reachability before blaming the release.
- **Return to the previous build** for a confirmed frontend regression only if the recorded target remains compatible and safe. In Cloudflare Pages, select the exact previous successful production deployment by ID, then choose **Rollback to this deployment**. Never pick a preview, a skipped build or simply the second row. Suspend new production pushes while recovering. The checker has no write permissions and cannot initiate rollback.

```sh
node scripts/release-check.mjs restored "$PREVIOUS_ASSET_FINGERPRINT"
```

Confirm the active deployment ID in Pages, repeat the critical flows and recheck error rates. The fingerprint compares the home and Events entry files, styles and module preloads. It does not verify every lazy chunk or database state. If the prior release has revision markers, run the full release check with its commit too. Resolve the issue in Git before the next deployment. Preserve recovery columns, pending uploads and expiry dates. Never downgrade SQL, reset production data or restore old credentials as part of a frontend rollback.

## Offline rehearsal

The isolated GitHub workflow builds with public fixtures, runs the release tests and exercises the browser without an external database. To replay just this group after the fixture build, use the following command in the same environment.

```sh
node --test --test-concurrency=1 scripts/pages-target.test.mjs scripts/release-check.test.mjs
```

The drill changes only in-memory responses. It checks an older build without markers, a broken candidate, a failed comparison while the wrong assets are still present and a successful comparison after restoring the old responses. Record actual hosted rollback and restore times only after a separate authorised rehearsal.
