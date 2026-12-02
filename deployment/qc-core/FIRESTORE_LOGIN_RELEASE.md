# Live Firestore login release — 10 November 2026

Project: `apl-qc-core-app-f5a3e` only. Named database: `apl-core-chat-app`, Native Standard, asia-south1. No employee-project or F: checkout access occurred.

- Verified `roles/datastore.user` for dedicated runtime `qc-core-review-runtime@apl-qc-core-app-f5a3e.iam.gserviceaccount.com`.
- Approved roster imported and every persisted ID/name/role/status verified: 42 total, 22 ghosts, 20 directors. No full roster or credentials included in frontend or build upload.
- Deny-all direct client rules released: ruleset `b3e5f7a4-2777-4db5-9261-912077b2af92` for the named database.
- Build `4f2c65ec-2e43-4766-9e9a-8a3c4317d568` SUCCESS; eight runtime/container files uploaded. Container digest `sha256:d5f784fe959dd5895a2e3b2fbbc05991898cc12b634ef78791996e651f60c5f1`.
- Cloud Run revision `aurobindo-review-api-00003-weq` deployed at zero traffic; real candidate login/recovery/logout and denied-ID checks passed. All candidate test sessions revoked.
- Promoted that revision to 100% traffic after candidate checks. Exact origin `https://apl-qc-core-app-f5a3e.web.app`, REVIEW_LOGIN_ENABLED=true, no SQL credentials/attachment and no human credentials deployed. CPU1/512MiB, max1 instance, concurrency12, timeout15s, min0.
- Same-origin Hosting API rewrite reused; no frontend/game deployment or Git push necessary. Prior revision for rollback: `aurobindo-review-api-00002-grb` (disabled login).

Login: https://apl-qc-core-app-f5a3e.web.app/review/login.html

Employee-ID-only identity is a claimed approved account, not proof of person. Sessions restore using HttpOnly __session cookie/recovery token. Chats/votes/attachments remain browser-local simulations, not shared data.

Final live browser verification results appended below.

Live Hosting UI verification PASS in Edge and WebKit: Employee-ID-only form, actual ghost/director account identity, reload/session restoration, missing-cookie bearer recovery, Secure/HttpOnly cookie, mobile profile fit and successful logout. Test sessions revoked and browser contexts closed. External origins blocked during browser checks. This is browser-engine validation, not physical phone certification.

