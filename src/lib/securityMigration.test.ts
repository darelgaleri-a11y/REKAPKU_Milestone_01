import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../supabase/migrations/004_security_hardening.sql", import.meta.url),
  "utf8"
);
const syncMigration = readFileSync(
  new URL("../../supabase/migrations/005_cloud_sync.sql", import.meta.url),
  "utf8"
);
const edgeGateway = readFileSync(
  new URL("../../supabase/functions/ai-analysis/index.ts", import.meta.url),
  "utf8"
);

describe("M07 database security migration contract", () => {
  it("does not assume device_sessions has an organization_id column", () => {
    expect(migration).not.toContain("device_sessions_tenant_integrity");
    expect(migration).not.toMatch(/tg_table_name\s*=\s*'device_sessions'[\s\S]{0,180}new\.organization_id/);
  });

  it("checks transaction actor references against the owning tenant", () => {
    expect(migration).toContain("transactions.created_by");
    expect(migration).toContain("transactions.updated_by");
  });

  it("keeps cloud consent readable to active tenant members but writable only by admins", () => {
    expect(migration).toMatch(/create policy cloud_ai_consents_org_read[\s\S]*?rekapku_is_active_member\(organization_id\)/);
    expect(migration).toMatch(/create policy cloud_ai_consents_org_insert[\s\S]*?rekapku_has_role\(array\['owner','admin'\]/);
    expect(migration).toMatch(/create policy cloud_ai_consents_org_update[\s\S]*?rekapku_has_role\(array\['owner','admin'\]/);
  });

  it("enforces immutable transaction identity and database period locks", () => {
    expect(migration).toContain("REKAPKU_TRANSACTION_IDENTITY_IMMUTABLE");
    expect(migration).toContain("REKAPKU_TRANSACTION_CREATOR_MUST_MATCH_ACTOR");
    expect(migration).toContain("REKAPKU_TRANSACTION_IDEMPOTENCY_KEY_MUST_MATCH_ID");
    expect(migration).toContain("REKAPKU_PERIOD_LOCKED");
    expect(migration).toContain("REKAPKU_PERIOD_LOCK_OVERLAP");
  });

  it("writes append-only audit events for transactions and period lock changes", () => {
    expect(migration).toContain("audit_logs_append_only");
    expect(migration).toContain("transactions_audit_after_change");
    expect(migration).toContain("period_locks_audit_after_change");
    expect(migration).toContain("'period_unlocked'");
  });

  it("does not grant browser clients physical ledger or audit deletion", () => {
    expect(migration).toContain("grant select, insert, update on public.transactions to authenticated");
    expect(migration).toContain("grant select on public.audit_logs to authenticated");
    expect(migration).not.toMatch(/grant[^;]*delete[^;]*on public\.transactions/i);
    expect(migration).not.toMatch(/grant[^;]*update[^;]*on public\.audit_logs/i);
  });

  it("binds transaction and import review attribution to the authenticated actor", () => {
    expect(migration).toContain("REKAPKU_TRANSACTION_UPDATER_MUST_MATCH_ACTOR");
    expect(migration).toContain("REKAPKU_IMPORT_APPROVER_MUST_MATCH_ACTOR");
    expect(migration).toContain("REKAPKU_IMPORT_REVIEWER_MUST_MATCH_ACTOR");
  });

  it("requires actor and timestamp whenever an import review state changes", () => {
    expect(migration).toMatch(/new\.status is distinct from old\.status[\s\S]*?new\.approved_by is distinct from auth\.uid\(\)[\s\S]*?new\.approved_at is null/);
    expect(migration).toMatch(/new\.review_status is distinct from old\.review_status[\s\S]*?new\.reviewed_by is distinct from auth\.uid\(\)[\s\S]*?new\.reviewed_at is null/);
  });

  it("keeps raw WhatsApp evidence inaccessible to browser roles in the sync milestone", () => {
    expect(migration).toContain("revoke all on public.whatsapp_imports, public.source_messages, public.import_items from anon, authenticated");
  });

  it("hardens the AI gateway origin, body, response, and cache boundaries", () => {
    expect(edgeGateway).toContain("const allowedOrigins = new Set(configuredOrigins)");
    expect(edgeGateway).toContain("readRequestBodyLimited(req, 65536)");
    expect(edgeGateway).toContain("readResponseTextLimited(providerResponse, 128 * 1024)");
    expect(edgeGateway).toContain('"Cache-Control": "no-store"');
    expect(edgeGateway).toContain('new TextDecoder("utf-8", { fatal: true })');
  });

  it("binds device sessions to active profiles and audits registration/revocation", () => {
    expect(syncMigration).toContain("REKAPKU_DEVICE_SESSION_FORBIDDEN");
    expect(syncMigration).toContain("device_session_registered");
    expect(syncMigration).toContain("device_session_revoked");
    expect(syncMigration).toContain("touch_rekapku_device_session");
    expect(syncMigration).toContain("revoke_rekapku_device_session");
  });

  it("prevents a user from claiming another person granted Cloud AI consent", () => {
    expect(migration).toContain("REKAPKU_CONSENT_ACTOR_MUST_MATCH_USER");
    expect(migration).toContain("REKAPKU_CONSENT_GRANTOR_IMMUTABLE_ON_REVOCATION");
    expect(migration).toContain("cloud_ai_consent_actor_guard");
  });
});
