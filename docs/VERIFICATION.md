# Verification — M01 to M04

## M04 checks completed
- M03 ZIP was extracted and compared against the M04 working tree. M03 source files were preserved; only README, package metadata, App, and styles were changed for M04, with reporting files/tests added.
- TypeScript/TSX transpile syntax check completed for all 26 source and test files: no syntax diagnostics.
- XLSX export was executed with representative financial data.
- Generated workbook opened successfully with an OOXML reader and exposed all seven expected sheets: Ringkasan, Harian, Bulanan, Tahunan, Per Unit, Kategori, Transaksi.
- Workbook summary values were checked: income Rp125.000, expense Rp25.000, difference Rp100.000.
- ZIP package integrity is checked when final archive is created.

## Checks not completed
- `npm install` could not complete in the environment. Offline install also failed because required packages were not present in the npm cache.
- Therefore the full React/Vite `npm run build` and Vitest `npm test` suite were not run. Run both locally before operational deployment.

## Security and data notes
- Backup files include local import source data and may contain raw WhatsApp content. Keep them private.
- Restore replaces the full local database after schema, row, duplicate-ID, and SHA-256 checksum validation.
- No cloud AI, Supabase credentials, service-role key, or cloud sync were added in M04.

## M05 checks
- M05 scope cross-checked against design `docs/09_AI_REVENUE_ANALYSIS.md`, Epic 5 backlog, database ERD and test plan.
- Analytics reuses the M04 confirmed-transaction report repository; draft, void and soft-deleted rows remain excluded.
- Period comparison uses the immediately preceding window with equal day count; zero previous income produces `N/A` growth.
- Coverage is limited to explicit imported report markers; missing calendar dates are not inferred.
- Local insight templates include numeric evidence, confidence, recommendations and limitations. Anomaly wording is restricted to "perlu diperiksa".
- Dexie schema v4 adds local analysis history without changing existing ledger records.
- Backup schema v4 includes analysis history and includes a schema-v3 compatibility path that verifies the legacy checksum before migration.
- Added tests for equal-length comparison windows, zero denominator, evidence-backed insights and schema-v3 backup migration.

## M05 verification limitations
- `npm install` timed out in the execution environment because package dependencies were unavailable; full `npm run build` and `npm test` could not be run.
- A global TypeScript check was attempted but is blocked by missing React, Dexie, Vite and Vitest packages. Its resulting module/type errors are environmental and do not constitute a successful build.
- No cloud AI provider is called in M05. This milestone is local rules/template analytics only.

## M06 checks
- Source tree cross-checked against current M05 application repository and design docs for Cloud AI opt-in, consent, data minimization, server gateway, output validation, and usage limits.
- TypeScript/TSX syntax transpilation completed for 38 source/test files with zero syntax diagnostics.
- JSON parse checks passed for `package.json` and `project-manifest.json`.
- Added tests for aggregate minimization and strict qualitative cloud response validation.
- SQL migration statically reviewed for profile self-read, owner/admin-only consent writes, report-role analysis reads, restricted feedback RPC, and service-role-only usage reservation.
- Edge Function statically reviewed for JWT/profile/consent checks, role enforcement, 64 KB request cap, aggregate arithmetic consistency, per-user 24-hour usage limit, provider timeout, and qualitative-only output validation.

## M06 checks not completed
- `npm install` timed out; offline package resolution confirmed `@supabase/supabase-js` is not cached. Therefore full `npm run build` and `npm test` were not run.
- Supabase migration has not been applied to a live staging project.
- Edge Function has not been deployed or exercised against a real Supabase Auth project/provider.
- Cloud AI is not operational until the owner provisions organization/profile records, applies migrations, configures secrets and frontend environment, and deploys the function.
- PostgreSQL ledger sync, outbox processing, multi-device conflict resolution, invitations, and full role-management UI are not included in this M06 patch.
