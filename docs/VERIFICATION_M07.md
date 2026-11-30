# Verification — M07 Security Hardening & Cloud Sync

## Static checks
- TypeScript/TSX transpile syntax check completed for 43 app/test files: no syntax diagnostics.
- Supabase Edge Function transpile syntax check: no syntax diagnostics.
- Security migration `004_security_hardening.sql` reviewed for tenant RLS, least-privilege grants, actor attribution, period lock guards, immutable transaction identity, actor attribution, UUID idempotency keys, and append-only audit.
- Cloud sync migration `005_cloud_sync.sql` reviewed for owner-bound device sessions and monotonic transaction versions.
- Hosting headers and CI workflow included.
- Cloud transaction pagination is ordered by stable ID.
- Local-only WhatsApp tables have no browser grants or RLS policies.
- Device session creation/revocation is tenant-bound and audit logged.
- ZIP integrity is checked after packaging.

## Automated tests
- `syncDecision.test.ts` covers new local push, safe remote pull, safe local push,
  simultaneous-edit conflict, unchanged rows, and offline pending-count visibility.
- `syncService.test.ts` checks manual ledger payloads, stable idempotency keys, WhatsApp description/source-reference minimization, and retry acknowledgement matching.
- Backup tests cover encrypted backup, restore validation, schema compatibility, and exclusion of device session identifiers and temporary sync locks.
- Security migration contract tests cover the M07 SQL guardrails.
- Full Vitest suite must be run with `npm test`.
- Production build must be run with `npm run build`.

## Staging checks required
- Apply migration 004 before migration 005; never apply 005 alone.
- Verify the deployed hosting provider actually serves the configured security headers.
- Verify GitHub Actions quality gate passes on the target branch.
- RLS tenant isolation using two organizations.
- Viewer cannot insert/update transactions.
- Inputter can write transactions only in own organization.
- Cross-tenant unit ID cannot be attached to a transaction.
- Device A syncs a transaction; Device B receives it.
- Two devices edit the same transaction; conflict appears without overwrite.
- Choose local / choose cloud resolution; version increments as expected.
- Revoke a device session and verify it cannot continue using that registered device session.
- Confirm raw WhatsApp tables have no client policies and no chat text appears in network payloads.
- Offline edits remain local and sync after reconnect.
