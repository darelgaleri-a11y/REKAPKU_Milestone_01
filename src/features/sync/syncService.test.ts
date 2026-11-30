import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { buildRemoteTransactionPayload, remoteTransactionMatchesLocal } from "./syncService";
import type { FinancialTransaction } from "../../types/transactions";

const manual: FinancialTransaction = {
  id: "d1f4f54c-4a0d-4f24-8c5f-7d8f6f15b1c2", importItemId: null, sourceMessageId: null,
  businessUnitId: "4e6f1f9b-0f1d-4c6a-8c91-1c1a2b3c4d5e", reportDate: "2026-11-30",
  transactionType: "income", amount: 125000, category: "Penjualan", paymentMethod: "Tunai",
  description: "Penjualan harian", createdAt: "2026-11-30T08:00:00.000Z",
  updatedAt: "2026-11-30T08:00:00.000Z", source: "manual", status: "confirmed",
  deletedAt: null, version: 2, syncBaseVersion: 1
};

describe("cloud transaction payload", () => {
  it("sends only the ledger fields and stable idempotency key", () => {
    const payload = buildRemoteTransactionPayload(manual, "org-1", "user-1", 2);
    expect(payload.id).toBe(manual.id);
    expect(payload.idempotency_key).toBe(manual.id);
    expect(payload.version).toBe(2);
    expect(payload.description).toBe("Penjualan harian");
    expect(payload.source_message_id).toBeNull();
    expect(payload.import_item_id).toBeNull();
    expect(payload.import_id).toBeNull();
  });

  it("never sends WhatsApp-derived descriptions or source references", () => {
    const imported: FinancialTransaction = { ...manual, source: "whatsapp_import", description: "Chat WA pribadi", sourceMessageId: "source-1", importItemId: "item-1" };
    const payload = buildRemoteTransactionPayload(imported, "org-1", "user-1", 1);
    expect(payload.description).toBeNull();
    expect(payload.source_message_id).toBeNull();
    expect(payload.import_item_id).toBeNull();
    expect(payload.import_id).toBeNull();
    expect(JSON.stringify(payload)).not.toContain("Chat WA pribadi");
  });

  it("recognizes a server-committed retry by comparing synchronized fields", () => {
    const payload = buildRemoteTransactionPayload(manual, "org-1", "user-1", 2);
    const remote = {
      id: payload.id, organization_id: payload.organization_id, business_unit_id: payload.business_unit_id,
      occurred_on: payload.occurred_on, type: payload.type, amount: payload.amount, category: payload.category,
      payment_method: payload.payment_method, description: payload.description, status: payload.status,
      source_type: payload.source_type, version: payload.version, created_at: payload.created_at,
      updated_at: "2026-11-30T08:01:00.000Z", deleted_at: payload.deleted_at,
      idempotency_key: payload.idempotency_key, created_by: payload.created_by
    };
    expect(remoteTransactionMatchesLocal(manual, remote)).toBe(true);
    expect(remoteTransactionMatchesLocal(manual, { ...remote, amount: 125001 })).toBe(false);
  });
});
