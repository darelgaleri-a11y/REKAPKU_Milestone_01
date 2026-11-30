# Milestone 03 — Transaction Management & Audit Trail

## Implemented
- Manual income/expense entry with date, unit, category, payment method, amount, and note.
- Transaction ledger with date, unit, type, status, and text filters.
- Confirmed, draft, and void status display; summary excludes draft/void.
- Transaction correction requires a reason and stores before/after snapshots.
- Soft delete and restore; records are retained locally.
- Void workflow requires a reason.
- Per-transaction audit history.
- Period lock with date range and mandatory reason.
- Overlapping period locks are rejected.
- Mutations inside locked periods are blocked.
- Dexie schema migration v3.
- Transaction repository unit tests.

## Business rules
- Rupiah amount is a positive safe integer.
- Income and expense are distinct transaction types.
- Corrections record actor label, timestamp, reason, before, and after.
- Soft delete does not physically remove ledger rows.
- Void records remain auditable and are excluded from summaries.
- Period locks block create, edit, void, archive, and restore for dates in the locked range.
- Manual transactions have no WhatsApp source; imported transactions retain their existing import/source message references.

## Known limitations
- Local MVP uses a fixed `local-admin` actor. User authentication and role-based authorization are part of cloud/security milestones.
- Period unlock currently uses a browser prompt; this will be replaced with a dedicated confirmation form.
- The current M02 approval flow still inserts its import-linked transaction shape; it remains backward-compatible in the local schema. A follow-up migration should unify its optional fields with the M03 transaction model.
- Runtime test/build must be run in an environment with dependencies installed.

## Run
```bash
npm install
npm test
npm run build
npm run dev
```
