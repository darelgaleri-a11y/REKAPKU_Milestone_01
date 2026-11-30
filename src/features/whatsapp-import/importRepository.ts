import { db } from "../../lib/db";
import type { BusinessUnit } from "../../types";
import type { ImportItem, LedgerTransaction, SourceMessage, WhatsAppImport } from "../../types/import";
import { PARSER_VERSION, parseWhatsAppText } from "./parser";

function id(): string {
  return crypto.randomUUID();
}
function stableHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

async function loadExistingImport(existing: WhatsAppImport, warning: string) {
  const [messages, items] = await Promise.all([
    db.sourceMessages.where("importId").equals(existing.id).sortBy("position"),
    db.importItems.where("importId").equals(existing.id).toArray()
  ]);
  return { record: existing, messages, items, warnings: [warning], duplicateImport: true };
}

export async function createWhatsAppImport(rawText: string, sourceName: string, units: BusinessUnit[]) {
  const normalizedText = rawText.trim().replace(/\r\n?/g, "\n");
  // Include parser version so old sessions are not reused after parser upgrades.
  const sourceHash = stableHash(`${PARSER_VERSION}\n${normalizedText}`);

  // sourceHash is a unique IndexedDB index. Reopen the old session for identical content.
  const existing = await db.whatsappImports.where("sourceHash").equals(sourceHash).first();
  if (existing) {
    return loadExistingImport(
      existing,
      "Laporan dengan isi yang sama sudah pernah diimpor. Sesi impor lama dibuka kembali agar tidak terjadi duplikasi."
    );
  }

  const preview = parseWhatsAppText(rawText, units);
  const now = new Date().toISOString();
  const importId = id();

  const record: WhatsAppImport = {
    id: importId,
    sourceName,
    sourceHash,
    parserVersion: PARSER_VERSION,
    status: "needs_review",
    rawText,
    messageCount: preview.messages.length,
    itemCount: preview.items.length,
    createdAt: now,
    updatedAt: now
  };

  const sourceRows: SourceMessage[] = preview.messages.map((m) => ({ id: id(), importId, ...m }));
  const messageIdByPosition = new Map(sourceRows.map((m) => [m.position, m.id]));
  const itemRows: ImportItem[] = preview.items.map((item) => ({
    id: id(),
    importId,
    sourceMessageId: messageIdByPosition.get(item.sourcePosition) || "",
    ...item,
    createdAt: now,
    updatedAt: now
  }));

  for (const item of itemRows) {
    if (!item.reportDate || !item.unitId || item.amount === null) continue;
    const same = await db.importItems.where("[reportDate+unitId]").equals([item.reportDate, item.unitId]).toArray();
    const prior = same.find((x) => x.amount === item.amount && x.reportStatus === item.reportStatus);
    const conflict = same.find((x) => x.amount !== item.amount && x.reportStatus === "reported");
    if (prior) {
      item.duplicateOf = prior.id;
      item.warnings.push("Kandidat mirip dengan impor sebelumnya.");
      item.reviewStatus = "needs_review";
    } else if (conflict) {
      item.conflict = true;
      item.warnings.push("Ada nominal berbeda untuk tanggal dan unit yang sama. Kemungkinan revisi.");
      item.reviewStatus = "needs_review";
    }
  }

  try {
    await db.transaction("rw", db.whatsappImports, db.sourceMessages, db.importItems, async () => {
      await db.whatsappImports.add(record);
      await db.sourceMessages.bulkAdd(sourceRows);
      if (itemRows.length) await db.importItems.bulkAdd(itemRows);
    });
  } catch (error) {
    // Handle two identical imports submitted concurrently.
    const racedDuplicate = await db.whatsappImports.where("sourceHash").equals(sourceHash).first();
    if (racedDuplicate && error instanceof DOMException && error.name === "ConstraintError") {
      return loadExistingImport(
        racedDuplicate,
        "Laporan yang sama baru saja diimpor pada sesi lain. Sesi tersebut dibuka kembali."
      );
    }
    throw error;
  }

  return { record, messages: sourceRows, items: itemRows, warnings: preview.warnings, duplicateImport: false };
}

export async function listImports(): Promise<WhatsAppImport[]> {
  return db.whatsappImports.orderBy("createdAt").reverse().toArray();
}

export async function getImportItems(importId: string): Promise<ImportItem[]> {
  return db.importItems.where("importId").equals(importId).toArray();
}

export async function getSourceMessage(sourceMessageId: string): Promise<SourceMessage | undefined> {
  return db.sourceMessages.get(sourceMessageId);
}

export async function updateImportItem(
  itemId: string,
  patch: Partial<Pick<ImportItem, "reportDate" | "unitId" | "unitName" | "amount" | "transactionType" | "reportStatus" | "description" | "reviewStatus" | "duplicateOf" | "conflict" | "warnings">>
): Promise<void> {
  const current = await db.importItems.get(itemId);
  if (!current) throw new Error("Kandidat impor tidak ditemukan.");
  const updated = { ...current, ...patch, updatedAt: new Date().toISOString() };
  const warnings = [...updated.warnings];
  if (!updated.unitId) warnings.push("Unit belum dipilih.");
  if (!updated.reportDate) warnings.push("Tanggal belum diisi.");
  if (updated.reportStatus === "reported" && (!Number.isSafeInteger(updated.amount) || (updated.amount ?? 0) <= 0)) {
    warnings.push("Nominal harus berupa bilangan Rupiah positif.");
  }
  updated.warnings = [...new Set(warnings)];
  if (updated.unitId && updated.reportDate && (updated.reportStatus !== "reported" || (updated.amount !== null && updated.amount > 0))) {
    updated.reviewStatus = "pending";
  } else {
    updated.reviewStatus = "needs_review";
  }
  await db.importItems.put(updated);
}

export async function approveImportItem(itemId: string): Promise<void> {
  const item = await db.importItems.get(itemId);
  if (!item) throw new Error("Kandidat impor tidak ditemukan.");
  if (item.reportStatus === "missing") throw new Error("Data kosong tidak dapat disetujui sebagai transaksi.");
  if (!item.unitId || !item.reportDate) throw new Error("Unit dan tanggal wajib dilengkapi.");
  if (item.reportStatus === "reported" && (!Number.isSafeInteger(item.amount) || (item.amount ?? 0) <= 0)) {
    throw new Error("Nominal harus lebih dari nol.");
  }
  if (item.duplicateOf || item.conflict) throw new Error("Kandidat memiliki duplikat atau konflik. Selesaikan pemeriksaan terlebih dahulu.");
  const unit = await db.businessUnits.get(item.unitId);
  if (!unit) throw new Error("Unit usaha tidak ditemukan.");
  if (!unit.isActive) throw new Error("Unit usaha sudah diarsipkan.");

  await db.transaction("rw", db.importItems, db.transactions, async () => {
    const updated = { ...item, reviewStatus: "approved" as const, updatedAt: new Date().toISOString() };
    await db.importItems.put(updated);
    if (item.reportStatus === "reported") {
      const transaction: LedgerTransaction = {
        id: id(),
        importItemId: item.id,
        sourceMessageId: item.sourceMessageId,
        businessUnitId: item.unitId!,
        reportDate: item.reportDate!,
        transactionType: item.transactionType,
        amount: item.amount!,
        description: item.description,
        createdAt: new Date().toISOString(),
        source: "whatsapp_import",
        status: "confirmed"
      };
      await db.transactions.add(transaction);
    }
  });
  await refreshImportStatus(item.importId);
}

export async function rejectImportItem(itemId: string): Promise<void> {
  const item = await db.importItems.get(itemId);
  if (!item) throw new Error("Kandidat impor tidak ditemukan.");
  await db.importItems.update(itemId, { reviewStatus: "rejected", updatedAt: new Date().toISOString() });
  await refreshImportStatus(item.importId);
}

export async function refreshImportStatus(importId: string): Promise<void> {
  const items = await db.importItems.where("importId").equals(importId).toArray();
  const allReviewed = items.length > 0 && items.every((item) => ["approved", "rejected"].includes(item.reviewStatus));
  await db.whatsappImports.update(importId, {
    status: allReviewed ? "approved" : "needs_review",
    updatedAt: new Date().toISOString()
  });
}
