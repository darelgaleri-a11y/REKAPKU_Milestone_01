import { db } from "../../lib/db";

const APP_ID = "REKAPKU";
const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_ENCRYPTED_BACKUP_BYTES = 70 * 1024 * 1024;
const MAX_BACKUP_PASSWORD_LENGTH = 1024;
const ENCRYPTION_ITERATIONS = 310_000;
const ENCRYPTED_BACKUP_APP = "REKAPKU-ENCRYPTED-BACKUP";
const BACKUP_SCHEMA_VERSION = 5;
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
  if (rows.length > 500_000) throw new Error(`Jumlah data ${name} melewati batas keamanan.`);
  const key = name === "appSettings" ? "key" : "id";
  const requiredStrings: Partial<Record<TableName, string[]>> = {
    businessUnits: ["name", "normalizedName", "createdAt", "updatedAt"],
    appSettings: ["value", "updatedAt"],
    whatsappImports: ["sourceName", "sourceHash", "parserVersion", "rawText", "createdAt", "updatedAt"],
    sourceMessages: ["importId", "hash", "text"],
    importItems: ["importId", "transactionType", "reportStatus", "reviewStatus", "evidenceText", "description"],
    transactions: ["businessUnitId", "reportDate", "transactionType", "createdAt"],
    auditLogs: ["entityType", "entityId", "action", "reason", "actor", "createdAt"],
    periodLocks: ["periodStart", "periodEnd", "lockedAt", "lockedBy", "reason"],
    analysisRuns: ["periodStart", "periodEnd", "comparisonStart", "comparisonEnd", "engineType", "datasetHash", "status", "createdAt"],
    analysisInsights: ["runId", "type", "title", "summary", "severity", "recommendation", "limitations", "createdAt"]
  };
  for (const [index, row] of rows.entries()) {
    if (!isObject(row) || !hasString(row, key)) throw new Error(`Data ${name} baris ${index + 1} tidak valid.`);
    for (const field of requiredStrings[name] ?? []) {
      if (!hasString(row, field)) throw new Error(`Data ${name} baris ${index + 1}: ${field} wajib berupa teks.`);
    }
    if (name === "businessUnits" && (typeof row.category !== "string" || typeof row.isActive !== "boolean" || !Array.isArray(row.aliases) || !row.aliases.every((v) => typeof v === "string"))) {
      throw new Error(`Data businessUnits baris ${index + 1} tidak lengkap.`);
    }
    if (name === "appSettings" && typeof row.value !== "string") throw new Error(`Data appSettings baris ${index + 1} tidak valid.`);
    if (name === "whatsappImports" && (
      !["processing","needs_review","approved","rejected","failed"].includes(String(row.status)) ||
      !Number.isSafeInteger(row.messageCount) || Number(row.messageCount) < 0 ||
      !Number.isSafeInteger(row.itemCount) || Number(row.itemCount) < 0
    )) throw new Error(`Data whatsappImports baris ${index + 1} tidak valid.`);
    if (name === "sourceMessages" && (
      !hasString(row,"importId") || !Number.isSafeInteger(row.position) ||
      !Number.isSafeInteger(row.lineStart) || !Number.isSafeInteger(row.lineEnd) ||
      typeof row.text !== "string" || (row.sender !== null && typeof row.sender !== "string") ||
      (row.timestamp !== null && typeof row.timestamp !== "string")
    )) throw new Error(`Data sourceMessages baris ${index + 1} tidak valid.`);
    if (name === "importItems" && (
      !hasString(row,"importId") ||
      !["income","expense"].includes(String(row.transactionType)) ||
      !["reported","holiday","closed","missing"].includes(String(row.reportStatus)) ||
      !["pending","approved","rejected","needs_review"].includes(String(row.reviewStatus)) ||
      typeof row.confidence !== "number" || row.confidence < 0 || row.confidence > 1 ||
      typeof row.conflict !== "boolean" || !Array.isArray(row.warnings) ||
      !row.warnings.every((v) => typeof v === "string") ||
      (row.amount !== null && (!Number.isSafeInteger(row.amount) || Number(row.amount) < 0))
    )) throw new Error(`Data importItems baris ${index + 1} tidak valid.`);
    if (name === "transactions" && (
      !hasString(row,"businessUnitId") || !hasString(row,"reportDate") ||
      !["income","expense"].includes(String(row.transactionType)) ||
      !Number.isSafeInteger(row.amount) || Number(row.amount) <= 0 ||
      !["confirmed","draft","void"].includes(String(row.status)) ||
      !["manual","whatsapp_import"].includes(String(row.source)) ||
      (row.deletedAt !== null && typeof row.deletedAt !== "string")
    )) throw new Error(`Data transactions baris ${index + 1} tidak valid.`);
    if (name === "auditLogs" && (
      !["transaction","period_lock"].includes(String(row.entityType)) ||
      !["created","updated","confirmed","voided","restored","period_locked","period_unlocked"].includes(String(row.action)) ||
      (row.beforeData !== null && !isObject(row.beforeData)) ||
      (row.afterData !== null && !isObject(row.afterData))
    )) throw new Error(`Data auditLogs baris ${index + 1} tidak valid.`);
    if (name === "periodLocks" && String(row.periodEnd) < String(row.periodStart)) {
      throw new Error(`Data periodLocks baris ${index + 1} tidak valid.`);
    }
    if (name === "analysisRuns" && (
      !["local_rules","cloud_llm"].includes(String(row.engineType)) ||
      !["completed","insufficient_data"].includes(String(row.status)) ||
      !isObject(row.metricsSnapshot)
    )) throw new Error(`Data analysisRuns baris ${index + 1} tidak valid.`);
    if (name === "analysisInsights" && (
      !["comparison","trend","contribution","anomaly","coverage","recommendation"].includes(String(row.type)) ||
      !["info","watch","important"].includes(String(row.severity)) ||
      typeof row.confidence !== "number" || row.confidence < 0 || row.confidence > 1 ||
      !isObject(row.evidence)
    )) throw new Error(`Data analysisInsights baris ${index + 1} tidak valid.`);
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
  const data = await db.transaction("r", [
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
  ],
    async () => {
      const values = await Promise.all(TABLES.map((name) => db.table(name).toArray()));
      const settings = (values[TABLES.indexOf("appSettings")] as Array<Record<string, unknown>>)
        .filter((setting) => !["sync.deviceSessionId", "sync.runLock"].includes(String(setting.key)));
      values[TABLES.indexOf("appSettings")] = settings;
      return Object.fromEntries(TABLES.map((name,index) => [name, values[index]])) as Record<TableName, unknown[]>;
    }
  );
  return {
    app: APP_ID, schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(), checksum: await sha256(canonicalData(data)), data
  };
}
export async function parseBackupText(text: string): Promise<BackupPayload> {
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    throw new Error("Ukuran backup melebihi batas 50 MB.");
  }
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("File backup bukan JSON yang valid."); }
  if (!isObject(parsed) || parsed.app !== APP_ID) throw new Error("File bukan backup REKAPKU.");
  if (![3, 4, BACKUP_SCHEMA_VERSION].includes(Number(parsed.schemaVersion))) throw new Error(`Versi backup tidak cocok. Dibutuhkan schema 3, 4, atau ${BACKUP_SCHEMA_VERSION}.`);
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
  await db.transaction("rw", [
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages,
    db.importItems, db.transactions, db.auditLogs, db.periodLocks, db.analysisRuns, db.analysisInsights,
    db.syncOutbox, db.syncConflicts,
  ],
    async () => {
      for (const name of TABLES) await db.table(name).clear();
      await db.syncOutbox.clear();
      await db.syncConflicts.clear();
      for (const name of TABLES) {
        const rows = name === "appSettings"
          ? checked.data[name].filter((row) => !["sync.deviceSessionId", "sync.runLock"].includes(String((row as Record<string, unknown>).key)))
          : checked.data[name];
        if (rows.length) await db.table(name).bulkAdd(rows);
      }
    }
  );
}


type EncryptedBackupEnvelope = {
  app: typeof ENCRYPTED_BACKUP_APP;
  version: 1;
  cipher: "AES-256-GCM";
  kdf: "PBKDF2-SHA256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
};

function toBase64(bytes: Uint8Array<ArrayBuffer>): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error("Format data terenkripsi tidak valid.");
  }
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
async function deriveBackupKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (!globalThis.crypto?.subtle) throw new Error("Browser tidak mendukung enkripsi backup.");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ENCRYPTION_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Encrypt a complete validated backup. The password is never stored in the file. */
export async function encryptBackupPayload(payload: BackupPayload, password: string): Promise<string> {
  if (password.length < 12) throw new Error("Kata sandi backup minimal 12 karakter.");
  if (password.length > MAX_BACKUP_PASSWORD_LENGTH) throw new Error("Kata sandi backup terlalu panjang.");
  const validated = await parseBackupText(JSON.stringify(payload));
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error("Browser tidak mendukung enkripsi backup. Gunakan browser modern melalui HTTPS.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(validated));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  const envelope: EncryptedBackupEnvelope = {
    app: ENCRYPTED_BACKUP_APP, version: 1, cipher: "AES-256-GCM",
    kdf: "PBKDF2-SHA256", iterations: ENCRYPTION_ITERATIONS,
    salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext))
  };
  const serialized = JSON.stringify(envelope);
  if (new TextEncoder().encode(serialized).byteLength > MAX_ENCRYPTED_BACKUP_BYTES) {
    throw new Error("Backup terenkripsi melebihi batas ukuran 70 MB.");
  }
  return serialized;
}

/** Decrypt then run the same schema, row, and checksum validation as a plain restore. */
export async function decryptBackupText(envelopeText: string, password: string): Promise<BackupPayload> {
  if (new TextEncoder().encode(envelopeText).byteLength > MAX_ENCRYPTED_BACKUP_BYTES) {
    throw new Error("Ukuran backup terenkripsi melebihi batas 70 MB.");
  }
  let envelope: unknown;
  try { envelope = JSON.parse(envelopeText); }
  catch { throw new Error("File backup terenkripsi tidak valid."); }
  if (!isObject(envelope) || envelope.app !== ENCRYPTED_BACKUP_APP ||
      envelope.version !== 1 || envelope.cipher !== "AES-256-GCM" ||
      envelope.kdf !== "PBKDF2-SHA256" || envelope.iterations !== ENCRYPTION_ITERATIONS ||
      !hasString(envelope, "salt") || !hasString(envelope, "iv") || !hasString(envelope, "ciphertext")) {
    throw new Error("Format atau parameter enkripsi backup tidak didukung.");
  }
  if (!password) throw new Error("Kata sandi backup wajib diisi.");
  if (password.length > MAX_BACKUP_PASSWORD_LENGTH) throw new Error("Kata sandi backup terlalu panjang.");
  try {
    const salt = fromBase64(String(envelope.salt));
    const iv = fromBase64(String(envelope.iv));
    const ciphertext = fromBase64(String(envelope.ciphertext));
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17) throw new Error("Invalid encrypted payload.");
    const key = await deriveBackupKey(password, salt);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext);
    return parseBackupText(new TextDecoder().decode(plaintext));
  } catch {
    throw new Error("Kata sandi salah atau file backup terenkripsi rusak.");
  }
}
