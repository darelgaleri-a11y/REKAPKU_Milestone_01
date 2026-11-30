# Milestone 07 — Security Hardening, Cloud Sync & Device Sessions

## Design alignment
M07 follows Epic 7 in `docs/design-reference/08_IMPLEMENTATION_BACKLOG.md` and completes
the security prerequisites needed for that epic. The design backlog separates Cloud Sync
(Epic 7) from Release Readiness (Epic 8). Formal UAT/release sign-off remains M08.

## Implemented

### Security hardening
- Supabase tenant-scoped RLS policies and least-privilege grants across organization, profile, unit, transaction, audit, period-lock, device-session, and AI tables.
- Browser access and RLS policies for raw WhatsApp imports, source messages, and parser evidence are absent; these remain local-only.
- Cross-tenant reference validation for transaction, unit, import, message, actor, and analysis relationships.
- Database-enforced period locks, overlapping lock prevention, immutable transaction identity, creator/updater attribution, UUID idempotency-key enforcement, and physical-delete protection.
- Append-only audit logs with database-side transaction and period-lock audit events.
- Actor-bound import review, transaction update, and Cloud AI consent attribution.
- Protected period-unlock RPC requiring an explicit reason.
- AES-256-GCM encrypted backup using PBKDF2-SHA256, validated authenticated restore, and backup schema v5.
- Device session ID and temporary sync lock excluded from backup export/restore; stale local sync queues are cleared during restore.
- Session-scoped Supabase auth storage with in-memory fallback.
- Zod strict validation for Cloud AI response data.
- Edge Function allowlisted CORS origins, no-store/security headers, bounded streaming request/response bodies, and strict UTF-8 decoding.
- Static hosting security headers and GitHub Actions test/build quality gate.

### Cloud sync
- Dexie schema v5 adds durable `syncOutbox` and `syncConflicts` tables.
- Version-aware transaction synchronization using local base version and remote version.
- Idempotent retry recognition when the server committed a write but the client lost its response.
- A cross-tab local sync lock prevents overlapping sync runs on the same browser database.
- Pending status includes unsynced offline transaction edits even before an outbox row is materialized.
- Optimistic concurrency update (`id + organization_id + version`) to avoid silent overwrites.
- Pull of remote transactions when local has no pending edits.
- New local transaction push with stable transaction UUID/idempotency key.
- Conflict queue when both local and remote have changed since the same base version.
- Explicit conflict choice: keep local or accept cloud version.
- Business unit sync with explicit conflict detection; differing unit values are never resolved by device clock.
- Supabase device session registration, last-seen update, self-only listing, and revoke.
- Device registration and revocation events are written to the server audit log.
- New Sync page in app navigation.
- Tenant-scoped RLS for business units, transactions, period locks, audit logs, and device sessions.
- Server-side append-only audit trigger for cloud transaction inserts/updates; authenticated clients cannot update/delete audit rows.
- Raw WhatsApp text, source messages, sender labels, and attachments are not synced.
- Pure version decision tests.

## Sync behavior
- Local-first remains the source of truth while offline.
- Only confirmed/draft/void ledger rows and unit master data are synchronized in M07.
- Transactions carry `version` and `syncBaseVersion`.
- If remote version equals local base version, local changes may be pushed.
- If local has no pending edits and remote is newer, remote is pulled.
- If both sides changed, a conflict is recorded; no last-write-wins.
- Transaction conflict resolution is explicit and version-checked.
- Cloud sync is unavailable until Supabase Auth, organization profile, schema migrations,
  and RLS policies are configured.

## Data boundary
- WhatsApp raw text, `source_messages`, `whatsapp_imports`, `import_items`, sender labels,
  and message evidence remain local-only.
- The cloud ledger stores the transaction summary, not its raw WhatsApp source content.
- Descriptions from WhatsApp-imported transactions remain local-only because the parser may
  copy source lines into the description field. Manually entered notes sync as ledger fields;
  do not put phone numbers or unnecessary personal data in those notes.
- Cloud AI consent remains separate from cloud sync authorization.

## Deployment
1. Apply initial `schema_postgres.sql`.
2. Apply `002_ai_analysis.sql`.
3. Apply `003_cloud_ai_gateway.sql`.
4. Apply `004_security_hardening.sql`.
5. Apply `005_cloud_sync.sql`.
6. Confirm each user has an active `profiles` row tied to an organization.
7. Set frontend `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
8. Deploy the PWA over HTTPS.
9. Sign in as an owner/admin and open Sinkronisasi Cloud.

## Known limitations
- M07 syncs transactions and business-unit master data. Raw WhatsApp source evidence, import queue,
  analytics history, and period locks are not synchronized yet.
- Unit aliases are local-only in this first sync release.
- Local legacy IDs must be UUIDs to sync with PostgreSQL; non-UUID records are flagged and need a later ID migration.
- Business unit conflict resolution requires an explicit user choice.
- Cloud sync currently requires an owner/admin role because the security baseline restricts master-unit writes to those roles.
- Device revocation blocks the app sync flow for that registered device session; it does not revoke the Supabase Auth refresh token globally. A revoked browser session must sign out and re-authenticate.
- Full role management, invitation provisioning, MFA, and global admin-driven revocation of another user’s Auth refresh token are not included.
- RLS and sync must be verified against a real Supabase staging project before production.
