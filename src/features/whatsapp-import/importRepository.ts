import { db } from "../../lib/db";
import { createSecureId, sha256Hex } from "../../lib/crypto";
import type { BusinessUnit } from "../../types";
import type { ImportItem, LedgerTransaction, SourceMessage, WhatsAppImport } from "../../types/import";
import { PARSER_VERSION, parseWhatsAppText } from "./parser";

function id(): string { return createSecureId(); }
function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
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
  // SHA-256 avoids the high collision risk of the previous 32-bit FNV fingerprint.
  const sourceHash = await sha256Hex(`${PARSER_VERSION}\n${normalizedText}`);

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
    id: importId, sourceName, sourceHash, parserVersion: PARSER_VERSION,
    status: "needs_review", rawText, messageCount: preview.messages.length,
    itemCount: preview.items.length, createdAt: now, updatedAt: now
  };

  const sourceRows: SourceMessage[] = preview.messages.map((message) => ({ id: id(), importId, ...message }));
  const messageIdByPosition = new Map(sourceRows.map((message) => [message.position, message.id]));
  const itemRows: ImportItem[] = preview.items.map((item) => ({
    id: id(), importId,
    sourceMessageId: messageIdByPosition.get(item.sourcePosition) || "",
    ...item, createdAt: now, updatedAt: now
  }));

  // Duplicate identity includes transaction type. Equal income and expense values
  // for the same date/unit are distinct facts and must not be merged.
  const firstInBatch = new Map<string, ImportItem>();
  for (const item of itemRows) {
    if (!item.reportDate || !item.unitId) continue;
    const key = `${item.reportDate}|${item.unitId}|${item.transactionType}`;
    const sameDateAndUnit = await db.importItems.where("[reportDate+unitId]").equals([item.reportDate, item.unitId]).toArray();
    const eligible = sameDateAndUnit.filter((row) => row.transactionType === item.transactionType && row.reviewStatus !== "rejected");
    const inBatch = firstInBatch.get(key);
    const candidates = inBatch ? [...eligible, inBatch] : eligible;
    const duplicate = candidates.find((row) => row.amount === item.amount && row.reportStatus === item.reportStatus);
    const conflict = candidates.find((row) => row.reportStatus === "reported" && item.reportStatus === "reported" && row.amount !== item.amount);
    if (duplicate) {
      item.duplicateOf = duplicate.id;
      item.warnings.push("Kandidat dengan jenis transaksi, tanggal, unit, dan nominal sama sudah ada.");
      item.reviewStatus = "needs_review";
    } else if (conflict) {
      item.conflict = true;
      item.warnings.push("Ada nominal berbeda untuk jenis transaksi, tanggal, dan unit yang sama. Periksa apakah ini revisi.");
      item.reviewStatus = "needs_review";
    }
    if (!firstInBatch.has(key)) firstInBatch.set(key, item);
  }

  try {
    await db.transaction("rw", db.whatsappImports, db.sourceMessages, db.importItems, async () => {
      // Re-check inside the transaction to handle two tabs importing simultaneously.
      const raced = await db.whatsappImports.where("sourceHash").equals(sourceHash).first();
      if (raced) throw new DOMException("Import already exists", "ConstraintError");
      await db.whatsappImports.add(record);
      if (sourceRows.length) await db.sourceMessages.bulkAdd(sourceRows);
      if (itemRows.length) await db.importItems.bulkAdd(itemRows);
    });
  } catch (error) {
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
  if (updated.reportDate && !validDate(updated.reportDate)) throw new Error("Tanggal laporan tidak valid.");
  const automaticWarnings = new Set([
    "Unit belum dipilih.", "Tanggal belum diisi.",
    "Nominal harus berupa bilangan Rupiah bulat dan tidak negatif.",
    "Nominal harus berupa bilangan Rupiah positif."
  ]);
  const warnings = [...(patch.warnings ?? current.warnings)].filter((warning) => !automaticWarnings.has(warning));
  if (!updated.unitId) warnings.push("Unit belum dipilih.");
  if (!updated.reportDate) warnings.push("Tanggal belum diisi.");
  if (updated.reportStatus === "reported" && (!Number.isSafeInteger(updated.amount) || (updated.amount ?? -1) < 0)) {
    warnings.push("Nominal harus berupa bilangan Rupiah bulat dan tidak negatif.");
  }
  updated.warnings = [...new Set(warnings)];
  if (updated.unitId && updated.reportDate && (updated.reportStatus !== "reported" || (updated.amount !== null && Number.isSafeInteger(updated.amount) && updated.amount >= 0))) {
    updated.reviewStatus = "pending";
  } else {
    updated.reviewStatus = "needs_review";
  }
  await db.importItems.put(updated);
}

export async function approveImportItem(itemId: string): Promise<void> {
  let importId = "";
  await db.transaction("rw", db.importItems, db.transactions, db.businessUnits, db.periodLocks, async () => {
    // Re-read inside the write transaction so double-clicks or concurrent tabs
    // cannot post the same import item twice.
    const item = await db.importItems.get(itemId);
    if (!item) throw new Error("Kandidat impor tidak ditemukan.");
    if (item.reviewStatus === "rejected") throw new Error("Kandidat yang ditolak tidak dapat disetujui.");
    if (item.reportStatus === "missing") throw new Error("Data kosong tidak dapat disetujui sebagai transaksi.");
    if (!item.unitId || !item.reportDate || !validDate(item.reportDate)) throw new Error("Unit dan tanggal valid wajib dilengkapi.");
    if (item.reportStatus === "reported" && (!Number.isSafeInteger(item.amount) || (item.amount ?? -1) < 0)) {
      throw new Error("Nominal harus berupa bilangan Rupiah bulat dan tidak negatif.");
    }
    if (item.duplicateOf || item.conflict) throw new Error("Kandidat memiliki duplikat atau konflik. Selesaikan pemeriksaan terlebih dahulu.");
    const unit = await db.businessUnits.get(item.unitId);
    if (!unit) throw new Error("Unit usaha tidak ditemukan.");
    if (!unit.isActive) throw new Error("Unit usaha sudah diarsipkan.");
    const locks = await db.periodLocks.toArray();
    if (locks.some((lock) => item.reportDate! >= lock.periodStart && item.reportDate! <= lock.periodEnd)) {
      throw new Error(`Periode ${item.reportDate} terkunci. Buka kunci periode sebelum menyetujui impor.`);
    }

    const existingTransaction = await db.transactions.where("importItemId").equals(item.id).first();
    if (item.reviewStatus !== "approved" || (item.reportStatus === "reported" && item.amount! > 0 && !existingTransaction)) {
      await db.importItems.put({ ...item, reviewStatus: "approved", updatedAt: new Date().toISOString() });
    }
    // An explicit Rp0 report is a valid report marker, but is not a money movement.
    if (item.reportStatus === "reported" && item.amount! > 0 && !existingTransaction) {
      const transaction: LedgerTransaction = {
        id: id(), importItemId: item.id, sourceMessageId: item.sourceMessageId,
        businessUnitId: item.unitId, reportDate: item.reportDate,
        transactionType: item.transactionType, amount: item.amount!,
        description: item.description, createdAt: new Date().toISOString(),
        source: "whatsapp_import", status: "confirmed"
      };
      await db.transactions.add(transaction);
    }
    importId = item.importId;
  });
  if (importId) await refreshImportStatus(importId);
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
