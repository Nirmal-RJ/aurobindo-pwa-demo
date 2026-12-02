# QC Core release without employee-project or database access

Owner scope: finish other setup steps while deferring **all access to the other project/database**. No further read-only inspection, IAM grant, SQL connection, schema creation or migration in the employee project is part of this phase.

## Prepared and applied in QC Core only

- Existing enabled backend APIs and runtime identity retained.
- Created `qc-core-review-build@apl-qc-core-app-f5a3e.iam.gserviceaccount.com`, without keys.
- Created Docker repository `asia-south1-docker.pkg.dev/apl-qc-core-app-f5a3e/qc-core-review`.
- Added backend source-upload allowlist `.gcloudignore`. Verified only Dockerfile, dependency manifests and runtime `src/` files enter the upload. No .env, credentials, scratch SQL clusters, dependencies, tests or private docs are uploaded.
- Added `src/disconnected.mjs` plus explicit `REVIEW_LOGIN_ENABLED=false` startup path. No SQL pool is created, no identity is queried, and credentials are rejected if accidentally present. Login, restore and logout return uncached 503 without cookies or accounts. Health reports alive=true, loginReady=false and databaseConnected=false; that is process liveness, not working login.
- Prepared `cloudbuild.review.yaml` using the dedicated build identity and cloud logging, and `cloud-run-disconnected.env.yaml` with no credentials. Connected-mode authentication behavior is retained when the explicit disconnected flag is absent.

## Earlier dedicated-builder IAM blocker

The active account `nirmal.redchariots@gmail.com` received **Policy update access denied** for `apl-qc-core-app-f5a3e:setIamPolicy`. The attempted builder role grant did not succeed. A project administrator must grant the build identity `roles/run.builder` in QC Core, or provide an authorized administrator sign-in. No other identity was used to bypass this restriction.

Exact grant for an administrator, in the **new QC Core project only**:

```powershell
gcloud projects add-iam-policy-binding apl-qc-core-app-f5a3e --member="serviceAccount:qc-core-review-build@apl-qc-core-app-f5a3e.iam.gserviceaccount.com" --role=roles/run.builder --condition=None
```

The build role permits image/source reads/writes and build logging. It does not give database access. Deployer permissions must also include acting as the build/runtime identities; configuring public service invocation may require an administrator. Do not grant the runtime Owner/Editor or any SQL role.

### Verified alternative selected by the owner

Subsequent read-only QC Core checks confirmed the existing default build identity `1083240281303-compute@developer.gserviceaccount.com` already has Editor, and the current user can act as both that identity and the dedicated runtime identity. The owner approved using this existing build path. `cloudbuild.review.yaml` now selects it; no role was elevated, no impersonation outside the user's verified permissions was used, and the dedicated runtime remains separate with no database-project grants. The unused dedicated build identity was retained, not deleted.

The four disconnected/actual-entrypoint/proxy/cache tests passed before build submission. Build `c88c64aa-6787-4ebf-be2f-656b63fcf2d1` was submitted in QC Core / asia-south1 using only 9 allowlisted backend files (20.8 KiB before compression). No credentials, local SQL fixtures or frontend media were uploaded. This build is not a Cloud Run or Hosting deployment; completion is recorded below after verification.

Verified **SUCCESS**, 9 November 2026, 18:19 IST. Image:

`asia-south1-docker.pkg.dev/apl-qc-core-app-f5a3e/qc-core-review/review-login@sha256:f1c7a94e0e87fc5cfe36d55ea5e5c9df4d0e34bbc0f79c2e4fb925b44ccf2b02`

The immutable digest is the reviewable deployment artifact. For any subsequent approved deployment, prefer this digest over the mutable disconnected-v1 tag, and retain the explicit disconnected environment file. Building the container does not establish live runtime health; Cloud Run/Hosting have not been deployed or tested live.

## Remaining non-database build/deployment commands — NOT EXECUTED

Only resume after administrator permission is resolved and deployment approval is clear. Commands target QC Core explicitly and include no Cloud SQL attachment, database URL or secret reference.

```powershell
gcloud builds submit review-backend --config=deployment/qc-core/cloudbuild.review.yaml --project=apl-qc-core-app-f5a3e

gcloud run deploy aurobindo-review-api --image=asia-south1-docker.pkg.dev/apl-qc-core-app-f5a3e/qc-core-review/review-login@sha256:f1c7a94e0e87fc5cfe36d55ea5e5c9df4d0e34bbc0f79c2e4fb925b44ccf2b02 --project=apl-qc-core-app-f5a3e --region=asia-south1 --service-account=qc-core-review-runtime@apl-qc-core-app-f5a3e.iam.gserviceaccount.com --execution-environment=gen2 --cpu=1 --memory=512Mi --min=0 --max=1 --concurrency=12 --timeout=15s --env-vars-file=deployment/qc-core/cloud-run-disconnected.env.yaml --allow-unauthenticated

npm run prepare:qc-core
npm run check:qc-core
firebase deploy --only hosting --project apl-qc-core-app-f5a3e --config firebase.qc-core.json
```

Do not add `--add-cloudsql-instances`, database secrets or runtime SQL-client grants in this phase. Login remains unavailable after such a release by design; chats remain simulated. Container builds/artifact storage and Hosting transfer can incur Blaze usage charges. The service is bounded to one instance and scales to zero; this is not a hard spending cap.

## Verification before any release claim

Disconnected endpoint tests and actual entrypoint tests must pass locally. After deployment, check exact service runtime identity, disconnected env, absent database/secret/Cloud SQL references, liveness JSON, all auth endpoints returning no-store 503, the frontend's unavailable/retry UI, public games, no missing assets and final Hosting release. Nothing is live merely because these commands/configurations exist.

No cross-project access, live database change, secret, Cloud Run deployment, Hosting deployment or Git push has occurred in this phase. The later owner-approved image build uses the existing permitted build identity described above; that supersedes the earlier build-blocked status.

Subsequent explicit owner approval authorized Cloud Run and Hosting publication in disconnected mode. Deployment and live checks are complete; see LIVE_RELEASE.md for exact revision, Hosting version, scope and limitations. This supersedes the earlier preparation-only/no-deployment statements above. Employee-project/database access remains on hold; no Git push.
