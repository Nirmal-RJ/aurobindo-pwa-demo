# QC Core live release — 9 November 2026

Owner explicitly approved deployment of the disconnected backend followed by the prepared frontend. Scope remained **QC Core only**, without connecting to or changing the employee project/database. No Git push was performed.

## Live addresses

- Frontend: https://apl-qc-core-app-f5a3e.web.app
- Review: https://apl-qc-core-app-f5a3e.web.app/review/
- Same-origin health: https://apl-qc-core-app-f5a3e.web.app/review-api/health

## Release identifiers

- Firebase project/site: `apl-qc-core-app-f5a3e` / project number `1083240281303`.
- Cloud Run service: `aurobindo-review-api`, `asia-south1`.
- Ready revision: `aurobindo-review-api-00001-m7g`, serving 100% of traffic.
- Image: `asia-south1-docker.pkg.dev/apl-qc-core-app-f5a3e/qc-core-review/review-login@sha256:f1c7a94e0e87fc5cfe36d55ea5e5c9df4d0e34bbc0f79c2e4fb925b44ccf2b02`.
- Final Hosting version: `projects/1083240281303/sites/apl-qc-core-app-f5a3e/versions/eda56935fa25324a`.
- Initial Hosting version: `d4b7ed33c4d99d73`; superseded to add no-cache headers for `/` and `/review/**` directory entry URLs after live checks found Firebase's default one-hour cache there.

## Verified runtime isolation

- Runtime identity: `qc-core-review-runtime@apl-qc-core-app-f5a3e.iam.gserviceaccount.com`.
- NODE_ENV=production, REVIEW_LOGIN_ENABLED=false, REVIEW_ORIGIN=https://apl-qc-core-app-f5a3e.web.app.
- No database environment variables, secret references, mounted volumes or Cloud SQL attachment.
- Second-generation execution, 1 CPU, 512 MiB, request concurrency 12, timeout 15 seconds.
- Cloud Run v2 API confirms service-level maxInstanceCount=1; minimum remains default zero. The CLI v1 view omits this service-level scaling field, so it was verified directly through the v2 API.
- The first deployment request at 256 MiB was rejected because gen2 requires at least 512 MiB. Retried successfully with 512 MiB. No employee-project setting was involved.
- Public invocation is enabled for Firebase routing. This disconnected revision does not authenticate anyone or query SQL. Health is liveness only and explicitly reports loginReady=false, databaseConnected=false.

## Live validation

- Direct Cloud Run and Firebase-rewritten health: HTTP 200, alive=true, loginReady=false, databaseConnected=false.
- `/review-api/me` GET and `/login`, `/logout` POST: HTTP 503, private/no-store cache, no Set-Cookie, explicit database-approval message. Disconnected logout does not falsely revoke a session or clear its cookie.
- Backend source URL `/review-backend/src/main.mjs`: 404 on Hosting; backend source/secrets not published as frontend files.
- Live hashes match the prepared source for homepage, app.js, session adapter and all five main game HTML entry files.
- `/` and `/review/` now return no-cache. Auth responses remain private/no-store.
- Headless Edge and WebKit passed live home/Games at 320/390/1440px, protected review retry/unavailable state, Employee-ID-only form, failed disconnected sign-in and absence of any issued local session. No page errors. Test browser routing blocked all employee/third-party hosts and service workers; no old-project requests were made by these tests.
- Live screenshots: `artifacts/qc-core-live/` (excluded from Hosting). Physical iPhone/Android, external Wall of Fame/YouTube embeds, worker/offline behavior on the live host and full gameplay are not certified by this smoke test.

Repeat browser smoke with AB_PLAYWRIGHT / AB_WEBKIT configured: `node tests/qc-core-live.browser.cjs`.

## Current product behavior

The frontend and games are published. Review login is intentionally unavailable; shared chat/votes/uploads were never enabled. Existing local-demo code is retained behind the session gate and is not promoted to shared data. Do not tell testers their Employee IDs should work yet.

## Still on hold

All employee-project IAM grants, SQL role/credential provisioning, schema migrations, roster/data access and database connectivity. Connecting the database requires a separate explicit owner instruction and production permission/network/TLS validation. It is not part of this release.

For rollback, use only this QC Core Hosting release/revision history. This is its first ready Cloud Run revision; there is no earlier ready review revision to switch to. Do not delete or alter employee-app resources or database tables as rollback. New-project build/artifact/Hosting/Cloud Run usage is billable under Blaze; scale-to-zero and the one-instance cap are not a hard spending cap.
