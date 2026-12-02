# Review backend handoff ? 9 November 2026

**Latest owner decision:** completely standalone QC Core database and reviewer roster. Read review-backend/STANDALONE.md first; no employee-project reads, credentials, table joins or IAM grants are required or authorized. Historical cross-project deployment steps in this copy handoff are superseded. Current provisioning results: deployment/qc-core/STANDALONE_STATUS.md.

To the agent working in this project:

Continue from **review-backend/README.md**. Everything needed to inspect, run tests, build and continue the login-only backend lives in review-backend/. Do not access or modify F:/aurobindo-pwa; it is the independent live employee PWA.

The finished frontend remains in review/. It was not overwritten. Source, disposable-SQL integration tests, optional sample browser tests, session schema, an independent lockfile, Dockerfile, env placeholders and separate-site Firebase routing template are included.

Owner decisions: employee-ID-only login; original 22 ghosts + 20 directors only, subject to authoritative access flags; persist login on device; independent review service/site; chat/votes/attachments are still simulated. Credentials are deliberately not copied. Obtain deployment access through the owner's authorized cloud account and keep secrets out of Git/frontend assets.

This turn authorizes copying only. Do not push, deploy, create cloud resources, alter production data or modify the employee PWA without an explicit owner instruction. Review API has not been deployed. Follow the README pending-work and release gates, especially the __session cookie, exact HTTPS origin, uncached API routing and frontend service-worker exclusion.

No root package, game frontend, game assets, review UI, existing server or root Firebase configuration was edited. The new review-backend is independent, but its intended production identity reads still depend on canonical accounts/access in the existing database; this is not full database isolation.

## Subsequent authorized local integration — 9 November 2026

The owner authorized local proxy integration and actual finished-UI testing after this copy snapshot. This is complete: root server now supports the loopback /review-api proxy, authentication bypasses worker caches, and the finished review UI passed against the real copied backend and independent synthetic PostgreSQL in Edge/WebKit. No employee-app checkout, production data, cloud changes, deployment or push was used. See review-backend/LOCAL_INTEGRATION.md for commands, exact results, changed files and remaining production prerequisites. The earlier copy-only statements above describe the original handoff, not current local integration status.
