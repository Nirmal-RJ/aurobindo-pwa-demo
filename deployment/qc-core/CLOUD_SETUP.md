# QC Core cloud setup — 9 November 2026

**Superseded cross-project plan:** the owner now requires a completely standalone database in QC Core. Do not execute the proposed old-project grant below or access that project. Current architecture: review-backend/STANDALONE.md. Historical metadata is retained only as a record; it is no longer a dependency.

## Applied under the owner's request to proceed with Cloud Run setup

Project: `apl-qc-core-app-f5a3e` (Blaze; project number `1083240281303`).

Enabled backend APIs in this project only:

- `run.googleapis.com`
- `cloudbuild.googleapis.com`
- `artifactregistry.googleapis.com`
- `secretmanager.googleapis.com`
- `sqladmin.googleapis.com`
- `iam.googleapis.com`

Created dedicated runtime identity:

`qc-core-review-runtime@apl-qc-core-app-f5a3e.iam.gserviceaccount.com`

No service-account key was generated. No runtime IAM roles, secrets, database users, SQL grants or migrations were applied. No Cloud Run service/container/repository was deployed/created. Hosting was not deployed. Employee-app services and database configuration were not modified.

## Existing database metadata — read-only discovery

| Setting | Verified value |
|---|---|
| Database project | `apl2026-bfeb6` |
| Instance | `aurobindo-db` |
| Region | `asia-south1` |
| Engine | PostgreSQL 17 |
| Connection name | `apl2026-bfeb6:asia-south1:aurobindo-db` |
| Application database | `aurobindo` (also `postgres` exists) |
| Public IP enabled | Yes |
| SSL policy | `ENCRYPTED_ONLY` |
| Server CA mode | `GOOGLE_MANAGED_CAS_CA` |
| Existing authorized network | `0.0.0.0/0` labelled Anywhere |

No employee rows, passwords or connection secrets were read. No network/SSL setting changed. The existing broad public authorized-network entry is a separate production configuration finding; do not remove or change it as part of this review setup without impact review and owner approval.

## Next proposed step — NOT EXECUTED

Grant the new runtime identity Cloud SQL Client in the database-owning project. This changes that project's IAM and requires explicit owner approval before applying:

```powershell
gcloud projects add-iam-policy-binding apl2026-bfeb6 --member="serviceAccount:qc-core-review-runtime@apl-qc-core-app-f5a3e.iam.gserviceaccount.com" --role="roles/cloudsql.client" --condition=None
```

This Google Cloud role permits the connection path; it does not grant PostgreSQL login or SQL table privileges. It applies at project scope and can permit connection to other instances in that project; the current instance listing contained only aurobindo-db. Do not grant Cloud SQL Admin, Editor, Owner or employee-table UPDATE access to the runtime account.

## Subsequent steps — pending, not applied

1. Confirm Cloud SQL Admin API is enabled in the database project; enable only with approval if missing.
2. Provision the review schema using a separately approved migration identity and the explicit migration script. Create a dedicated SQL runtime role with the permissions in `review-backend/RESTRICTED_DATABASE.md`; do not reuse employee-app credentials.
3. Store only the runtime connection secret in Secret Manager in QC Core. Grant the runtime Secret Accessor on that one secret, not the entire project. Keep the migration credential separate and out of the runtime.
4. Prepare a Cloud SQL connector/attached-instance connection; do not add public authorized networks or use an unverified plaintext direct connection. Select/verify a Cloud Run execution environment compatible with the instance's CAS CA mode (second generation), network route and encryption. Runtime's current SSL compatibility option still needs the production connection review documented in the backend notes.
5. Configure the exact origin `https://apl-qc-core-app-f5a3e.web.app`, production mode, bounded pool/instance settings and the new runtime identity. Let Cloud Run supply its PORT; do not force the development REVIEW_PORT setting.
6. Prepare the build identity and deployer permissions, then present the dedicated Cloud Run deployment for approval. No employee-app service is reused or redeployed. Deploy Hosting only after the service and same-origin rewrite are ready and separately authorized.

The source permission fix and restricted-role SQL/Edge/WebKit tests are complete locally; they do not prove live IAM, SQL grants, connection/TLS, Firebase forwarding or device behavior. Chats/votes/attachments remain local simulations.

## Subsequent owner instruction: defer all employee-project/database access

The owner requested completing other setup while leaving that project and DB untouched. A dedicated QC Core build identity and image repository were created; no further old-project reads, IAM grants, SQL access or credentials were used. The build-role grant in QC Core was rejected because the signed-in account lacks setIamPolicy permission. The owner will arrange this role in Google Cloud IAM; this is not confirmation that it has been granted yet. No alternate identity was used to bypass that restriction.

Explicit disconnected backend mode, sanitized source-upload configuration and build/deployment commands are prepared in RELEASE_DISCONNECTED.md. Four local endpoint/actual-process/proxy/cache tests pass; staged frontend hash checks still pass. No images were built, no services/Hosting were deployed and no Git push occurred in this phase. The earlier proposed cross-project grant remains unexecuted and is on hold.
