import Dexie, { type Table } from "dexie";
import type { AppSetting, BusinessUnit } from "../types";
import type { ImportItem, LedgerTransaction, SourceMessage, WhatsAppImport } from "../types/import";
import type { AuditLog, FinancialTransaction, PeriodLock } from "../types/transactions";
import type { StoredAnalysisInsight, StoredAnalysisRun } from "../features/ai-analysis/analyticsTypes";
import type { SyncConflict, SyncOutboxItem } from "../features/sync/syncTypes";

export class RekapkuDatabase extends Dexie {
  businessUnits!: Table<BusinessUnit, string>;
  appSettings!: Table<AppSetting, string>;
  whatsappImports!: Table<WhatsAppImport, string>;
  sourceMessages!: Table<SourceMessage, string>;
  importItems!: Table<ImportItem, string>;
  transactions!: Table<FinancialTransaction | LedgerTransaction, string>;
  auditLogs!: Table<AuditLog, string>;
  periodLocks!: Table<PeriodLock, string>;
  analysisRuns!: Table<StoredAnalysisRun, string>;
  analysisInsights!: Table<StoredAnalysisInsight, string>;
  syncOutbox!: Table<SyncOutboxItem, string>;
  syncConflicts!: Table<SyncConflict, string>;

  constructor() {
    super("rekapku-local");
    this.version(1).stores({
      businessUnits: "&id, &normalizedName, name, isActive, updatedAt",
      appSettings: "&key, updatedAt"
    });
    this.version(2).stores({
      businessUnits: "&id, &normalizedName, name, isActive, updatedAt",
      appSettings: "&key, updatedAt",
      whatsappImports: "&id, &sourceHash, status, createdAt",
      sourceMessages: "&id, importId, [importId+position], hash",
      importItems: "&id, importId, sourceMessageId, reportDate, unitId, reviewStatus, duplicateOf, [reportDate+unitId]",
      transactions: "&id, &importItemId, sourceMessageId, businessUnitId, reportDate, status, [reportDate+businessUnitId]"
    });
    this.version(3).stores({
      businessUnits: "&id, &normalizedName, name, isActive, updatedAt",
      appSettings: "&key, updatedAt",
      whatsappImports: "&id, &sourceHash, status, createdAt",
      sourceMessages: "&id, importId, [importId+position], hash",
      importItems: "&id, importId, sourceMessageId, reportDate, unitId, reviewStatus, duplicateOf, [reportDate+unitId]",
      transactions: "&id, importItemId, sourceMessageId, businessUnitId, reportDate, status, deletedAt, [reportDate+businessUnitId], [status+deletedAt]",
      auditLogs: "&id, entityType, entityId, action, createdAt, [entityType+entityId]",
      periodLocks: "&id, periodStart, periodEnd, lockedAt"
    }).upgrade(async (tx) => {
      await tx.table("transactions").toCollection().modify((record: Record<string, unknown>) => {
        record.importItemId = record.importItemId ?? null;
        record.sourceMessageId = record.sourceMessageId ?? null;
        record.category = record.category ?? "";
        record.paymentMethod = record.paymentMethod ?? "";
        record.description = record.description ?? "";
        record.updatedAt = record.updatedAt ?? record.createdAt ?? new Date().toISOString();
        record.deletedAt = record.deletedAt ?? null;
        record.version = record.version ?? 1;
      });
    });
    this.version(4).stores({
      businessUnits: "&id, &normalizedName, name, isActive, updatedAt",
      appSettings: "&key, updatedAt",
      whatsappImports: "&id, &sourceHash, status, createdAt",
      sourceMessages: "&id, importId, [importId+position], hash",
      importItems: "&id, importId, sourceMessageId, reportDate, unitId, reviewStatus, duplicateOf, [reportDate+unitId]",
      transactions: "&id, importItemId, sourceMessageId, businessUnitId, reportDate, status, deletedAt, [reportDate+businessUnitId], [status+deletedAt]",
      auditLogs: "&id, entityType, entityId, action, createdAt, [entityType+entityId]",
      periodLocks: "&id, periodStart, periodEnd, lockedAt",
      analysisRuns: "&id, periodStart, periodEnd, createdAt, datasetHash, status",
      analysisInsights: "&id, runId, type, severity, createdAt, feedback"
    });
    this.version(5).stores({
      businessUnits: "&id, &normalizedName, name, isActive, updatedAt",
      appSettings: "&key, updatedAt",
      whatsappImports: "&id, &sourceHash, status, createdAt",
      sourceMessages: "&id, importId, [importId+position], hash",
      importItems: "&id, importId, sourceMessageId, reportDate, unitId, reviewStatus, duplicateOf, [reportDate+unitId]",
      transactions: "&id, importItemId, sourceMessageId, businessUnitId, reportDate, status, deletedAt, [reportDate+businessUnitId], [status+deletedAt]",
      auditLogs: "&id, entityType, entityId, action, createdAt, [entityType+entityId]",
      periodLocks: "&id, periodStart, periodEnd, lockedAt",
      analysisRuns: "&id, periodStart, periodEnd, createdAt, datasetHash, status",
      analysisInsights: "&id, runId, type, severity, createdAt, feedback",
      syncOutbox: "&id, entityType, entityId, status, createdAt, [entityType+entityId], [status+createdAt]",
      syncConflicts: "&id, entityType, entityId, status, detectedAt, [entityType+entityId], [status+detectedAt]"
    }).upgrade(async (tx) => {
      await tx.table("transactions").toCollection().modify((record: Record<string, unknown>) => {
        record.syncBaseVersion = record.syncBaseVersion ?? 0;
      });
    });
  }
}

export const db = new RekapkuDatabase();

export async function initializeLocalDatabase(): Promise<void> {
  await db.open();
}
