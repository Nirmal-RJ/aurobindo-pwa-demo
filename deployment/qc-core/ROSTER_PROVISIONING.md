# Approved standalone reviewer roster — 9 November 2026

The owner supplied and approved 42 standalone reviewers: 22 ghosts and 20 directors. No live employee-project database was queried to obtain or verify this roster. Names came from the owner's message only.

## Data handling

- Employee ID is the unique key. Similar names are not merged, punctuation differences remain intact, and TZE placeholder names remain exactly supplied. Full identities are retained only in the ignored private roster and the standalone database.
- Approved identity JSON is under ignored `review-backend/private/approved-reviewers.json`. Generated transactional import SQL and verification CSV are under ignored `review-backend/scratch/standalone-provision/`.
- No roster was added to frontend files, source upload, Hosting or Git. Backend `.gcloudignore` still uploads only nine runtime/container files; public staging hashes remain unchanged.
- Preparation validates all IDs/roles against the existing policy and exact 42/22/20 counts. Import refuses to overwrite a populated roster. No password or token is present in the import file.

## Verification and managed import

Local disposable PostgreSQL test passed: exact names/roles for all 42, login/restore/logout for every account using a restricted SQL role, excluded ID denied and repeat import refused without changing rows.

The current user cannot read the private administrator secret. Instead, provisioning uses the user's existing Cloud SQL import/export permission and the documented managed SQL import feature. No denied secret contents are accessed, no administrator password is reset and no alternate identity is impersonated.

Created temporary bucket `gs://apl-qc-core-app-f5a3e-bootstrap-20261109` in QC Core, asia-south1; verified project number 1083240281303, enforced public-access prevention, uniform bucket-level IAM and soft-delete disabled for cleanup. Granted only the instance import service identity temporary bucket-scoped storage.objectAdmin, not a project-wide grant and not a runtime database permission.

Schema/roster import operation `a38c4c51-e428-4146-88df-3b150000002f` completed DONE in `qc-core-db`, database `qc_core`, as the managed postgres import user. This creates only `review_auth.accounts`, sessions and audit schema in QC Core's own database.

Actual database verification/export and temporary-object/access cleanup results are recorded after completion below. Do not claim that seeding the roster enables live login: the dedicated runtime still has no SQL/secret access or database attachment, and the live service remains REVIEW_LOGIN_ENABLED=false. Runtime access and live login verification are a separate remaining step.

## Verified completion

- Managed schema/roster import completed successfully, including in-transaction counts of 42/22/20. No existing roster was overwritten.
- CSV export was rejected with HTTP 403; no CSV data was retrieved and no export permissions were added. Exact verification instead used the already permitted managed import operation to execute read-only server-side assertions against the known approved rows, returning only success/failure. It did not retrieve a database dump or administrator secret.
- Assertion operation **896343f2-0d0f-48bb-819d-9be90000002f** completed DONE without errors. Bidirectional EXCEPT checks and the row count prove exactly the supplied Employee ID/name/role/status set, with no missing or extra rows. SQL contained no passwords or tokens.
- Removed bootstrap.sql and verify.sql from the temporary bucket, revoked its bucket-only SQL service-identity grant, verified ownership/emptiness and deleted the bucket. Soft-delete was disabled for these temporary objects. No import/export bucket or extra bucket access remains.
- Approved JSON and generated SQL remain in ignored private/scratch paths for controlled local administration; they are excluded from backend builds and frontend publishing. No Git push or frontend change.
- Standalone runtime remains unconnected/disabled. Actual live login is not yet tested or enabled; local restricted-role login/restore/logout passed for all 42 entries.
