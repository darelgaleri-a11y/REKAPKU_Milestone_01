import Dexie, { type Table } from "dexie";
import type { AppSetting, BusinessUnit } from "../types";
import type { ImportItem, LedgerTransaction, SourceMessage, WhatsAppImport } from "../types/import";

export class RekapkuDatabase extends Dexie {
  businessUnits!: Table<BusinessUnit, string>;
  appSettings!: Table<AppSetting, string>;
  whatsappImports!: Table<WhatsAppImport, string>;
  sourceMessages!: Table<SourceMessage, string>;
  importItems!: Table<ImportItem, string>;
  transactions!: Table<LedgerTransaction, string>;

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
  }
}

export const db = new RekapkuDatabase();

export async function initializeLocalDatabase(): Promise<void> {
  await db.open();
}
