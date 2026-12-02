# REKAPKU Patch Notes — Integration & Data Integrity

Baseline reviewed: `f951973f3adcbcfa445f2586d67a155372aa5c5d` (`main`, 2026-12-02).

## Audit findings addressed

1. The runtime entry point rendered the older localStorage MVP while the Dexie-backed feature modules were not connected to navigation.
2. `package.json` omitted `dexie-react-hooks`, `@supabase/supabase-js`, and `fake-indexeddb`, causing TypeScript failures and six Vitest suites to fail loading in the latest inspected CI run.
3. Legacy localStorage rows had no controlled migration into the newer import/review model.
4. Import duplicate matching did not include transaction type, so same-value income and expense candidates could be misclassified.
5. Import approval did not check period locks and could create a second ledger row if the same candidate was approved twice concurrently.
6. Period overlap checks and transaction period-lock checks occurred outside their write transactions, leaving race windows.
7. Soft delete used the `voided` audit action, reducing audit clarity.
8. Import fingerprints and analytics dataset hashes used 32-bit FNV hashes.
9. The parser did not preserve explicit Rp0 as a reported marker.
10. The transaction date default used UTC ISO slicing rather than the user's local calendar date.
11. Security documentation overstated server-side verification of Cloud AI metrics; the gateway currently validates client-supplied aggregates but does not recompute them from the cloud ledger.

## Baseline CI evidence

The inspected GitHub Actions run reported:

- `npm run typecheck`: failed because `dexie-react-hooks` and `@supabase/supabase-js` were missing; the missing hooks package also caused downstream implicit-any diagnostics.
- `npm test`: 8 test files passed and 6 suites failed to load because `@supabase/supabase-js` and `fake-indexeddb/auto` were unavailable; 45 individual tests passed in the suites that loaded.
- `npm install` reported 9 dependency vulnerabilities (6 moderate, 1 high, 2 critical). The patch does not run `npm audit fix --force`; the dependency tree must be audited after lockfile regeneration.

## Verification status for this patch

The patch source is prepared for the stated baseline. A full dependency install and runtime test/build were not available in this environment. Run the commands in `README-PATCH.md` and complete staging/UAT before production use.
