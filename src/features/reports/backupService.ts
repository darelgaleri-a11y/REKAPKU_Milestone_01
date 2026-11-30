import { db } from "../../lib/db";

const APP_ID = "REKAPKU";
const BACKUP_SCHEMA_VERSION = 4;
const LEGACY_TABLES = ["businessUnits", "appSettings", "whatsappImports", "sourceMessages", "importItems", "transactions", "auditLogs", "periodLocks"] as const;
const TABLES = ["businessUnits", "appSettings", "whatsappImports", "sourceMessages", "importItems", "transactions", "auditLogs", "periodLocks", "analysisRuns", "analysisInsights"] as const;
type TableName = typeof TABLES[number];
export type BackupPayload = {
  app: string;
  schemaVersion: number;
  exportedAt: string;
  checksum: string;
  data: Record<TableName, unknown[]>;
};
export type BackupCounts = Record<TableName, number>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasString(value: Record<string, unknown>, key: string): boolean {
  return typeof value[key] === "string" && (value[key] as string).length > 0;
}
function validateRows(name: TableName, rows: unknown[]): void {
  const key = name === "appSettings" ? "key" : "id";
  for (const [index, row] of rows.entries()) {
    if (!isObject(row) || !hasString(row, key)) throw new Error(`Data ${name} baris ${index + 1} tidak valid.`);
    if (name === "businessUnits" && (!hasString(row,"name") || !hasString(row,"normalizedName") || typeof row.isActive !== "boolean")) {
      throw new Error(`Data businessUnits baris ${index + 1} tidak lengkap.`);
    }
    if (name === "appSettings" && typeof row.value !== "string") throw new Error(`Data appSettings baris ${index + 1} tidak valid.`);
    if (name === "transactions") {
      if (!hasString(row,"businessUnitId") || !hasString(row,"reportDate") ||
          !["income","expense"].includes(String(row.transactionType)) ||
          !Number.isSafeInteger(row.amount) || Number(row.amount) <= 0 ||
          !["confirmed","draft","void"].includes(String(row.status))) {
        throw new Error(`Data transactions baris ${index + 1} tidak valid.`);
      }
    }
    if (name === "periodLocks" && (!hasString(row,"periodStart") || !hasString(row,"periodEnd") || String(row.periodEnd) < String(row.periodStart))) {
      throw new Error(`Data periodLocks baris ${index + 1} tidak valid.`);
    }
  }
  const ids = rows.map((row) => (row as Record<string, unknown>)[key] as string);
  if (new Set(ids).size !== ids.length) throw new Error(`Backup memiliki ID ganda pada tabel ${name}.`);
}
function canonicalData(data: Record<TableName, unknown[]>, schemaVersion = BACKUP_SCHEMA_VERSION): string {
  const names = schemaVersion === 3 ? LEGACY_TABLES : TABLES;
  const ordered = Object.fromEntries(names.map((name) => [name, data[name]]));
  return JSON.stringify({ app: APP_ID, schemaVersion, data: ordered });
}
async function sha256(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("Browser tidak mendukung pemeriksaan checksum SHA-256.");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2,"0")).join("");
}
export function getBackupCounts(payload: BackupPayload): BackupCounts {
  return Object.fromEntries(TABLES.map((name) => [name, payload.data[name].length])) as BackupCounts;
}
export async function createBackupPayload(): Promise<BackupPayload> {
  const data = await db.transaction("r",
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
    async () => {
      const values = await Promise.all(TABLES.map((name) => db.table(name).toArray()));
      return Object.fromEntries(TABLES.map((name,index) => [name, values[index]])) as Record<TableName, unknown[]>;
    }
  );
  return {
    app: APP_ID, schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(), checksum: await sha256(canonicalData(data)), data
  };
}
export async function parseBackupText(text: string): Promise<BackupPayload> {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("File backup bukan JSON yang valid."); }
  if (!isObject(parsed) || parsed.app !== APP_ID) throw new Error("File bukan backup REKAPKU.");
  if (parsed.schemaVersion !== 3 && parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) throw new Error(`Versi backup tidak cocok. Dibutuhkan schema 3 atau ${BACKUP_SCHEMA_VERSION}.`);
  if (!isObject(parsed.data)) throw new Error("Bagian data backup tidak ditemukan.");
  const data = {} as Record<TableName, unknown[]>;
  const sourceTables = parsed.schemaVersion === 3 ? LEGACY_TABLES : TABLES;
  for (const name of sourceTables) {
    const rows = parsed.data[name];
    if (!Array.isArray(rows)) throw new Error(`Tabel ${name} tidak ada atau formatnya rusak.`);
    validateRows(name, rows);
    data[name] = rows;
  }
  if (typeof parsed.checksum !== "string" || !/^[a-f0-9]{64}$/i.test(parsed.checksum)) {
    throw new Error("Checksum backup tidak ditemukan atau formatnya tidak valid.");
  }
  if (parsed.schemaVersion === 3) { data.analysisRuns = []; data.analysisInsights = []; }
  const expected = await sha256(canonicalData(data, Number(parsed.schemaVersion)));
  if (expected.toLowerCase() !== parsed.checksum.toLowerCase()) {
    throw new Error("Checksum backup tidak cocok. File mungkin rusak atau telah diubah.");
  }
  return {
    app: APP_ID, schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: typeof parsed.exportedAt === "string" ? parsed.exportedAt : "",
    checksum: await sha256(canonicalData(data)), data
  };
}
export async function restoreBackupPayload(payload: BackupPayload): Promise<void> {
  // Validate again at the write boundary. The restore replaces all local records atomically.
  const checked = await parseBackupText(JSON.stringify(payload));
  await db.transaction("rw",
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
    async () => {
      for (const name of TABLES) await db.table(name).clear();
      for (const name of TABLES) {
        const rows = checked.data[name];
        if (rows.length) await db.table(name).bulkAdd(rows);
      }
    }
  );
}
