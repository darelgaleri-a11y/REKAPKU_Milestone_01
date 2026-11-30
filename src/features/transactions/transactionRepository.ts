import { db } from "../../lib/db";
import type { BusinessUnit } from "../../types";
import type { AuditLog, FinancialTransaction, PeriodLock, TransactionInput } from "../../types/transactions";

const actor = "local-admin";
function id(): string { return crypto.randomUUID(); }
function now(): string { return new Date().toISOString(); }

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}
export async function assertPeriodOpen(date: string): Promise<void> {
  const locks = await db.periodLocks.toArray();
  if (locks.some((lock) => date >= lock.periodStart && date <= lock.periodEnd)) {
    throw new Error(`Periode ${date} terkunci. Buka kunci periode sebelum mengubah transaksi.`);
  }
}
async function assertUnit(unitId: string): Promise<BusinessUnit> {
  const unit = await db.businessUnits.get(unitId);
  if (!unit) throw new Error("Unit usaha tidak ditemukan.");
  if (!unit.isActive) throw new Error("Unit usaha tidak aktif. Aktifkan kembali sebelum mencatat transaksi.");
  return unit;
}
function validateInput(input: TransactionInput): void {
  if (!input.reportDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.reportDate)) throw new Error("Tanggal transaksi wajib diisi.");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new Error("Nominal harus berupa bilangan Rupiah positif.");
  if (!input.businessUnitId) throw new Error("Unit usaha wajib dipilih.");
}
async function addAudit(
  entityId: string, action: AuditLog["action"],
  beforeData: Record<string, unknown> | null,
  afterData: Record<string, unknown> | null,
  reason: string
) {
  const entry: AuditLog = { id: id(), entityType: "transaction", entityId, action, beforeData, afterData, reason, actor, createdAt: now() };
  await db.auditLogs.add(entry);
}

export async function createManualTransaction(input: TransactionInput): Promise<FinancialTransaction> {
  validateInput(input);
  await assertUnit(input.businessUnitId);
  await assertPeriodOpen(input.reportDate);
  const stamp = now();
  const record: FinancialTransaction = {
    id: id(), importItemId: null, sourceMessageId: null,
    businessUnitId: input.businessUnitId, reportDate: input.reportDate,
    transactionType: input.transactionType, amount: input.amount,
    category: input.category?.trim() || "", paymentMethod: input.paymentMethod?.trim() || "",
    description: input.description?.trim() || "", createdAt: stamp, updatedAt: stamp,
    source: "manual", status: "confirmed", deletedAt: null, version: 1
  };
  await db.transaction("rw", db.transactions, db.auditLogs, async () => {
    await db.transactions.add(record);
    await addAudit(record.id, "created", null, record as unknown as Record<string, unknown>, "Transaksi manual dibuat");
  });
  return record;
}

export async function updateTransaction(idValue: string, input: TransactionInput, reason: string): Promise<FinancialTransaction> {
  validateInput(input);
  if (!reason.trim()) throw new Error("Alasan koreksi wajib diisi.");
  const current = await db.transactions.get(idValue) as FinancialTransaction | undefined;
  if (!current || current.deletedAt) throw new Error("Transaksi tidak ditemukan atau sudah dihapus.");
  if (current.status === "void") throw new Error("Transaksi void tidak dapat diedit.");
  await assertUnit(input.businessUnitId);
  await assertPeriodOpen(current.reportDate);
  await assertPeriodOpen(input.reportDate);
  const updated: FinancialTransaction = {
    ...current, ...input, category: input.category?.trim() || "",
    paymentMethod: input.paymentMethod?.trim() || "", description: input.description?.trim() || "",
    updatedAt: now(), version: current.version + 1
  };
  await db.transaction("rw", db.transactions, db.auditLogs, async () => {
    await db.transactions.put(updated);
    await addAudit(idValue, "updated", current as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, reason.trim());
  });
  return updated;
}

export async function voidTransaction(idValue: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error("Alasan void wajib diisi.");
  const current = await db.transactions.get(idValue) as FinancialTransaction | undefined;
  if (!current || current.deletedAt) throw new Error("Transaksi tidak ditemukan.");
  await assertPeriodOpen(current.reportDate);
  const updated = { ...current, status: "void" as const, updatedAt: now(), version: current.version + 1 };
  await db.transaction("rw", db.transactions, db.auditLogs, async () => {
    await db.transactions.put(updated);
    await addAudit(idValue, "voided", current as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, reason.trim());
  });
}

export async function softDeleteTransaction(idValue: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error("Alasan hapus wajib diisi.");
  const current = await db.transactions.get(idValue) as FinancialTransaction | undefined;
  if (!current || current.deletedAt) throw new Error("Transaksi tidak ditemukan.");
  await assertPeriodOpen(current.reportDate);
  const updated = { ...current, deletedAt: now(), updatedAt: now(), version: current.version + 1 };
  await db.transaction("rw", db.transactions, db.auditLogs, async () => {
    await db.transactions.put(updated);
    await addAudit(idValue, "voided", current as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, `Soft delete: ${reason.trim()}`);
  });
}

export async function restoreTransaction(idValue: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error("Alasan pemulihan wajib diisi.");
  const current = await db.transactions.get(idValue) as FinancialTransaction | undefined;
  if (!current || !current.deletedAt) throw new Error("Transaksi terhapus tidak ditemukan.");
  await assertPeriodOpen(current.reportDate);
  const updated = { ...current, deletedAt: null, updatedAt: now(), version: current.version + 1 };
  await db.transaction("rw", db.transactions, db.auditLogs, async () => {
    await db.transactions.put(updated);
    await addAudit(idValue, "restored", current as unknown as Record<string, unknown>, updated as unknown as Record<string, unknown>, reason.trim());
  });
}

export async function listTransactions(filters: {
  from?: string; to?: string; unitId?: string; type?: string; status?: string; includeDeleted?: boolean;
} = {}): Promise<FinancialTransaction[]> {
  const all = await db.transactions.toArray() as FinancialTransaction[];
  return all.filter((t) =>
    (filters.includeDeleted || !t.deletedAt) &&
    (!filters.from || t.reportDate >= filters.from) &&
    (!filters.to || t.reportDate <= filters.to) &&
    (!filters.unitId || t.businessUnitId === filters.unitId) &&
    (!filters.type || t.transactionType === filters.type) &&
    (!filters.status || t.status === filters.status)
  ).sort((a,b) => b.reportDate.localeCompare(a.reportDate) || b.createdAt.localeCompare(a.createdAt));
}

export async function getTransactionAudit(transactionId: string): Promise<AuditLog[]> {
  return db.auditLogs.where("[entityType+entityId]").equals(["transaction", transactionId]).reverse().sortBy("createdAt");
}

export async function listPeriodLocks(): Promise<PeriodLock[]> {
  return db.periodLocks.orderBy("periodStart").reverse().toArray();
}
export async function lockPeriod(start: string, end: string, reason: string): Promise<PeriodLock> {
  if (!start || !end || end < start) throw new Error("Rentang periode tidak valid.");
  if (!reason.trim()) throw new Error("Alasan penguncian wajib diisi.");
  const existing = await db.periodLocks.toArray();
  if (existing.some((p) => overlaps(start, end, p.periodStart, p.periodEnd))) throw new Error("Rentang periode bertumpang tindih dengan periode terkunci.");
  const lock: PeriodLock = { id: id(), periodStart: start, periodEnd: end, lockedAt: now(), lockedBy: actor, reason: reason.trim() };
  await db.transaction("rw", db.periodLocks, db.auditLogs, async () => {
    await db.periodLocks.add(lock);
    await db.auditLogs.add({ id: id(), entityType: "period_lock", entityId: lock.id, action: "period_locked", beforeData: null, afterData: lock as unknown as Record<string, unknown>, reason: lock.reason, actor, createdAt: now() });
  });
  return lock;
}
export async function unlockPeriod(lockId: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error("Alasan membuka kunci wajib diisi.");
  const lock = await db.periodLocks.get(lockId);
  if (!lock) throw new Error("Periode terkunci tidak ditemukan.");
  await db.transaction("rw", db.periodLocks, db.auditLogs, async () => {
    await db.periodLocks.delete(lockId);
    await db.auditLogs.add({ id: id(), entityType: "period_lock", entityId: lockId, action: "period_unlocked", beforeData: lock as unknown as Record<string, unknown>, afterData: null, reason: reason.trim(), actor, createdAt: now() });
  });
}
