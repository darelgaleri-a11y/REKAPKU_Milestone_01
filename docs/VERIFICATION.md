# Verification Record — REKAPKU M01–M07

## M04 — Reporting
- XLSX export previously checked with representative data and seven expected worksheets.
- Full React/Vite build and complete Vitest suite were not run because dependencies were unavailable in the build environment.

## M05 — Local analytics
- Analytics scope checked against the design PRD, AI analysis design, ERD, backlog, and test plan.
- Comparison uses equal-length periods; zero previous income produces N/A growth.
- Draft, void, and soft-deleted transactions are excluded from financial aggregates.
- Coverage uses explicit report markers; missing calendar days are not inferred.
- Full build and test suite were not run.

## M06 — Optional Cloud AI
- Source checked for opt-in consent, aggregate-only minimization, neutral unit labels, server-side gateway, strict response validation, and usage limits.
- Static TypeScript/TSX transpilation and JSON checks were previously completed for M06.
- Supabase migration and Edge Function have not been deployed to a live staging project.
- Cloud AI is not operational until Supabase users/profiles, migrations, secrets, and Edge Function deployment are configured.
- PostgreSQL ledger sync, outbox, multi-device conflict resolution, MFA, and user provisioning are not part of M06.

## M07 — Security hardening
- Added encrypted backup using Web Crypto AES-256-GCM and PBKDF2-SHA256 (310,000 iterations), random per-file salt and IV, and authenticated decryption.
- Restore validates schema version, all ten local table shapes, duplicate IDs, file size, and SHA-256 checksum before atomic replacement.
- Added tests for encrypted round-trip, wrong password, weak/overlong password, tampered ciphertext, malformed envelope, oversized input, malformed source evidence, and schema-v3 compatibility.
- Supabase auth storage changed to session-scoped storage with an in-memory fallback.
- Added migration `004_security_hardening.sql` for tenant-scoped RLS, least-privilege grants, cross-tenant reference guards, actor-bound reviewer/approver/updater/consent attribution, period-lock enforcement, immutable transaction identity, append-only audit, period-lock audit, and protected unlock RPC.
- Added static hosting security headers and a GitHub Actions quality gate.

## Static checks in this package
- ZIP integrity is checked after packaging.
- Global TypeScript transpile check completed for 37 `.ts`/`.tsx` application and test files: zero syntax diagnostics. This is a syntax check, not a full type check.
- JSON configuration files are parsed.
- SQL migration is reviewed statically for policy and trigger coverage.

## Not verified here
- Full `npm test` and `npm run build` require installed dependencies; they have not been run in this environment.
- Migration 004 has not been applied to Supabase staging. RLS, trigger ordering, tenant isolation, period lock enforcement, actor attribution, and RPC permissions need live database tests.
- Security headers need verification on the actual hosting provider; `_headers` is not supported by every host.
- No physical Android UAT, backup/restore drill on a device, penetration test, or external security audit has been performed.
- Ledger sync/outbox, multi-device conflict resolution, MFA enrollment, session revocation UI, and user provisioning remain unimplemented.

## Required staging tests
1. Create two organizations and at least one user for each.
2. Verify each user cannot read or mutate the other organization's units, imports, transactions, audit, period locks, or AI history.
3. Verify inputter cannot edit/void confirmed transactions and viewer cannot read raw chat evidence.
4. Verify owner/admin can lock a period and unlock only through `unlock_rekapku_period_lock` with a reason.
5. Verify insert/update/delete on audit logs is rejected for browser roles.
6. Verify transactions in locked dates cannot be inserted, edited, moved, or physically deleted.
7. Verify a transaction cannot reference a unit, import, message, or actor from another organization.
8. Verify encrypted backup restores with the correct password and fails with a wrong password or tampered file.
9. Verify HSTS/CSP and other response headers on the deployed host.
10. Run `npm test`, `npm run build`, and Android offline/online UAT before production.

## M07 — Cloud Sync & device sessions
- Added version-aware transaction push/pull, local outbox, conflict queue, and explicit conflict resolution.
- Added owner/admin-only unit and transaction sync, device-session registration/heartbeat/revocation, and local session marker exclusion from backups.
- Added migration `005_cloud_sync.sql` after `004_security_hardening.sql`.
- TypeScript/TSX transpile syntax check completed for 43 files with zero syntax diagnostics. This is not a full type-check/build.
- Supabase staging sync, RLS, device revocation, and multi-device conflict tests remain pending.


## M07 checks
- Reviewed design Epic 7 (Cloud Sync), security design, and the test plan. Formal UAT/release readiness remains M08.
- Added ordered cloud pagination, retry-safe transaction acknowledgement, same-version content drift conflict detection, cross-tab sync locking, and UUID-bound cloud idempotency keys.
- Replaced an invalid placeholder in `syncService.test.ts` with Vitest tests for payload minimization and idempotent retry recognition.
- Added migration contract tests for browser-inaccessible raw WhatsApp tables and active-profile device sessions.
- Added device session registration/revocation audit events.
- Full npm/Vitest/build and live Supabase staging tests remain pending because dependency installation timed out and no staging credentials/project are available in this environment.
