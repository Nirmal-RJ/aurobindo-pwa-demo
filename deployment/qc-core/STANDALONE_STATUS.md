> ACTIVE DECISION: Firestore. See review-backend/CURRENT_STATUS.md relative to repository root. Previous SQL plans below are historical.

> CURRENT 10 November: SQL selected again. Runtime code restored; cloud recreation held pending runtime IAM/secret access. See review-backend/SQL_RESTORATION.md relative to repository root. Historical states below are superseded.

> CURRENT: Firestore selected. Database creation was permission-denied; migration and SQL deletion are pending. See review-backend/FIRESTORE_MIGRATION.md (relative to repository root). Earlier SQL evidence below is historical.

# Standalone database provisioning — 9 November 2026

Owner explicitly requested a separate database in QC Core with no dependency on any other project. All cloud commands in this phase target **apl-qc-core-app-f5a3e only**. No employee-project inspection, IAM grant, data read/write, account copy or migration was performed.

## Requested resources

- Instance `qc-core-db`; operation `b6d46e23-9722-4da9-b0ac-1e5a0000002f`.
- PostgreSQL 17, Enterprise edition, shared-core `db-f1-micro`, zonal, `asia-south1`.
- SSD 10 GiB; automatic growth limit 20 GiB.
- Seven daily backups and seven-day PITR, deletion protection.
- Connector enforcement REQUIRED, ENCRYPTED_ONLY SSL, no broad authorized networks added.
- Planned database `qc_core`; actual creation/security verification recorded below when operation completes.

This small starter configuration is billed independently, has no high availability/shared-core SLA and can require resizing for future chat workloads. It does not use capacity or connections from the employee instance. Keep deletion protection; changing/deleting this cloud instance is not routine test cleanup.

## Standalone application changes

- Added own `review_auth.accounts` with Employee ID/name/role/status and blocked-by-default eligibility.
- Login/session store now queries only own roster and sessions; no public employee tables, email join or external identity endpoint.
- Session/audit foreign keys target own tables. Schema refuses silently retaining legacy foreign-key targets in reused development databases.
- Retained the approved role/ID allowlist, Employee-ID-only input, role/eligibility revalidation, 90-day sessions, __session cookie, restore/logout/recovery, stale-response guards and existing UI/game layouts.
- Migrated SQL/preview/browser fixtures to the standalone schema and SELECT-only roster runtime role. Five local SQL/disconnected/proxy tests pass, including schema idempotency, default blocked status and role-policy mismatch. Actual SQL/production-entrypoint/Edge/WebKit E2E also passes without any employee-project tables.

## Build/runtime

Build `ad7bad82-573a-4a20-bf89-e7d94f2cd133` verified SUCCESS. New immutable image:

`asia-south1-docker.pkg.dev/apl-qc-core-app-f5a3e/qc-core-review/review-login@sha256:71cc26b06c31b4830065bcf44ce826b08e93b4643648fd3285a033f3b5098524`

The update retains REVIEW_LOGIN_ENABLED=false, no database URL/secret references or Cloud SQL attachment. No real roster is populated. Live login remains unavailable pending own schema/bootstrap, roster and runtime access. Previous disconnected image/revision remain available for rollback only within QC Core.

## Pending owner data/configuration

- Approved standalone reviewer list: Employee ID, full display name, ghost/director role and allowed/blocked status. No fake names or production employee records are imported automatically.
- Own administrative schema bootstrap, restricted SQL runtime role, secret storage and own-project connector/runtime IAM. Database passwords/session tokens must never be shown in chat, frontend, logs or Git.
- Live end-to-end login verification only after those are configured. Chat/votes/attachments still remain simulated until separately implemented.

Current architecture and local commands: `review-backend/STANDALONE.md`. This supersedes all historical cross-project database plans. Existing external report/YouTube links were preserved and are not used as an identity/database source.

## Verified completed resources

- Instance creation operation finished DONE at 19:32 IST on 9 November 2026.
- Created database **qc_core**, UTF8, on the own-project instance.
- Initialized a generated postgres administrator password and stored it only in **QC Core Secret Manager**, secret `qc-core-db-admin`, version 1. Password update operation `4fd29a5a-b762-4fe0-9517-1f590000002f` finished successfully. No credential was displayed, put in argv/URLs/frontend files or committed. No runtime access to this administrative secret was granted; do not use it as the application runtime credential.
- New live backend revision **aurobindo-review-api-00002-grb** is ready and serves 100% of traffic using the standalone image above. Same-origin health verified alive=true, loginReady=false, databaseConnected=false; runtime has no DB environment variables, secret references or SQL attachment.
- Instance/database exist independently. **Live schema/roster provisioning and restricted runtime credential/connector/IAM remain pending**; creating the SQL database does not itself create authenticated reviewers. No synthetic test accounts were inserted into the live database. Login stays disabled.
- No employee-project commands or data access occurred in this standalone phase. Games/frontend unchanged; 853 staged hashes still pass. No Git push.

## Subsequent approved roster provisioning

The owner supplied the independent 42-reviewer roster. Own schema and exactly 22 ghost/20 director accounts are now provisioned and verified using QC Core managed import and server-side known-roster assertions. No production employee-project lookup or copy was used. Temporary import objects/bucket/access were removed. Full details and permission boundaries: ROSTER_PROVISIONING.md. This supersedes the earlier schema/roster-pending state; restricted runtime credential/connector/IAM and live sign-in remain pending, so login is still disabled.
