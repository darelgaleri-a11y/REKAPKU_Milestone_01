import { db, initializeLocalDatabase } from "./db";
import { createSecureId, sha256Hex } from "./crypto";
import { normalizeUnitText } from "../features/units/unitRepository";
import type { BusinessUnit } from "../types";
import type { Candidate, Unit as LegacyUnit } from "../parser";
import type { ImportItem, ReportStatus, SourceMessage, WhatsAppImport } from "../types/import";

const LEGACY_STORAGE_KEY = "rekapku-mvp-v1";
const MIGRATION_SETTING_KEY = "migration.legacyLocalStorage.v1";
const LEGACY_PARSER_VERSION = "legacy-localstorage-v1";

type LegacyStorage = Pick<Storage, "getItem">;
type LegacyPayload = { units: LegacyUnit[]; rows: Candidate[] };
export type InitializationSummary = {
  legacyRowsMigrated: number;
  defaultUnitsSeeded: number;
  migrationAlreadyCompleted: boolean;
  legacyPayloadUnreadable: boolean;
};

const DEFAULT_UNITS: Array<{ id: string; name: string; aliases: string[] }> = [
  { id: "omi-putra", name: "OMI PUTRA", aliases: ["OMI PUTRA"] },
  { id: "omi-putri", name: "OMI PUTRI", aliases: ["OMI PUTRI"] },
  { id: "warung", name: "WARUNG", aliases: ["WARUNG"] },
  { id: "kantin-minum-putra", name: "KANTIN MINUM PUTRA", aliases: ["KANTIN MINUM PUTRA"] },
  { id: "kantin-minum-putri", name: "KANTIN MINUM PUTRI", aliases: ["KANTIN MINUM PUTRI"] },
  { id: "kantin-wadai-putra", name: "KANTIN WADAI PUTRA", aliases: ["KANTIN WADAI PUTRA"] },
  { id: "kantin-wadai-putri", name: "KANTIN WADAI PUTRI", aliases: ["KANTIN WADAI PUTRI"] },
  { id: "londry-putra", name: "LONDRY PUTRA", aliases: ["LONDRY PUTRA", "LAUNDRY PUTRA"] },
  { id: "londry-putri", name: "LONDRY PUTRI", aliases: ["LONDRY PUTRI", "LAUNDRY PUTRI"] },
  { id: "kantin-mi", name: "KANTIN MI", aliases: ["KANTIN MI"] },
  { id: "pangkalan-gas", name: "PANGKALAN GAS", aliases: ["PANGKALAN GAS"] },
  { id: "galeri", name: "GALERI", aliases: ["GALERI"] }
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
function readLegacyPayload(raw: string | null): LegacyPayload | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    const units = Array.isArray(parsed.units)
      ? parsed.units.filter((unit): unit is LegacyUnit => isRecord(unit) && typeof unit.id === "string" && typeof unit.name === "string")
      : [];
    const rows = Array.isArray(parsed.rows)
      ? parsed.rows.filter((row): row is Candidate => isRecord(row) && typeof row.id === "string")
      : [];
    return { units, rows };
  } catch {
    // Keep the original localStorage value untouched. A malformed legacy payload is not deleted.
    return null;
  }
}
function cleanAliases(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const unique = new Map<string, string>();
  for (const value of values) {
    if (typeof value !== "string") continue;
    const clean = value.trim().replace(/\s+/g, " ");
    const key = normalizeUnitText(clean);
    if (key) unique.set(key, clean);
  }
  return [...unique.values()];
}
function reportStatusFor(candidate: Candidate, amount: number | null): ReportStatus {
  if (candidate.special === "LIBUR") return "holiday";
  if (candidate.special === "TUTUP") return "closed";
  if (candidate.special === "TIDAK LAPOR") return "missing";
  return amount === null ? "missing" : "reported";
}

/**
 * Opens the local database, seeds the initial unit master when needed, and imports
 * the old localStorage MVP data into the review queue. Old "approved" rows were
 * only marked as reviewed by the MVP; they are deliberately NOT posted to the ledger.
 */
export async function initializeAppDatabase(storage?: LegacyStorage): Promise<InitializationSummary> {
  await initializeLocalDatabase();
  let rawLegacy: string | null = null;
  try {
    const source = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
    rawLegacy = source?.getItem(LEGACY_STORAGE_KEY) ?? null;
  } catch {
    // Storage can be unavailable in private browsing. The app can still use IndexedDB.
  }

  const marker = await db.appSettings.get(MIGRATION_SETTING_KEY);
  if (marker) return { legacyRowsMigrated: 0, defaultUnitsSeeded: 0, migrationAlreadyCompleted: true, legacyPayloadUnreadable: false };

  const legacy = readLegacyPayload(rawLegacy);
  const legacyPayloadUnreadable = rawLegacy !== null && legacy === null;
  const existingUnits = await db.businessUnits.toArray();
  const byNormalizedName = new Map(existingUnits.map((unit) => [unit.normalizedName, unit] as const));
  const unitIdMap = new Map<string, string>();
  const unitsToAdd: BusinessUnit[] = [];
  const now = new Date().toISOString();

  const resolveOrCreateUnit = (nameValue: string, oldId?: string, aliases: string[] = []): BusinessUnit => {
    const name = nameValue.trim().replace(/\s+/g, " ");
    const normalizedName = normalizeUnitText(name);
    if (!normalizedName) throw new Error("Nama unit lama tidak valid.");
    const found = byNormalizedName.get(normalizedName);
    if (found) {
      if (oldId) unitIdMap.set(oldId, found.id);
      return found;
    }
    const pending = unitsToAdd.find((unit) => unit.normalizedName === normalizedName);
    if (pending) {
      if (oldId) unitIdMap.set(oldId, pending.id);
      pending.aliases = cleanAliases([...pending.aliases, ...aliases, name]);
      return pending;
    }
    const id = oldId && isUuid(oldId) ? oldId : createSecureId();
    const unit: BusinessUnit = {
      id, name, normalizedName, category: "", aliases: cleanAliases([...aliases, name]),
      isActive: true, createdAt: now, updatedAt: now
    };
    unitsToAdd.push(unit);
    byNormalizedName.set(normalizedName, unit);
    if (oldId) unitIdMap.set(oldId, id);
    return unit;
  };

  for (const unit of legacy?.units ?? []) {
    resolveOrCreateUnit(unit.name, unit.id, unit.aliases ?? []);
  }

  // Keep the original 12-unit starter master for fresh installs.
  let defaultUnitsSeeded = 0;
  if (existingUnits.length === 0 && (legacy?.units.length ?? 0) === 0) {
    for (const unit of DEFAULT_UNITS) {
      resolveOrCreateUnit(unit.name, unit.id, unit.aliases);
      defaultUnitsSeeded++;
    }
  }

  const legacyRows = legacy?.rows ?? [];
  const importId = legacyRows.length ? createSecureId() : null;
  const rawText = legacyRows.map((row) => typeof row.source === "string" ? row.source : "").filter(Boolean).join("\n\n---\n\n");
  const sourceHash = legacyRows.length ? await sha256Hex(`${LEGACY_PARSER_VERSION}\n${rawText}`) : null;
  let importRecord: WhatsAppImport | null = importId && sourceHash ? {
    id: importId, sourceName: "Migrasi data REKAPKU versi sebelumnya", sourceHash,
    parserVersion: LEGACY_PARSER_VERSION, status: "needs_review", rawText,
    messageCount: legacyRows.length, itemCount: legacyRows.length,
    createdAt: now, updatedAt: now
  } : null;
  // The migration marker may be absent in a backup made by an older app version.
  // A stable legacy source hash prevents the same payload being imported again.
  const legacyImportAlreadyExists = importRecord
    ? Boolean(await db.whatsappImports.where("sourceHash").equals(importRecord.sourceHash).first())
    : false;
  if (legacyImportAlreadyExists) importRecord = null;

  const sourceMessages: SourceMessage[] = [];
  const importItems: ImportItem[] = [];
  const firstItemByKey = new Map<string, ImportItem>();
  for (const [index, candidate] of legacyRows.entries()) {
    const oldUnitId = typeof candidate.unitId === "string" ? candidate.unitId : null;
    let unit = oldUnitId ? unitsToAdd.find((item) => item.id === unitIdMap.get(oldUnitId)) ?? existingUnits.find((item) => item.id === unitIdMap.get(oldUnitId)) : undefined;
    const unitName = typeof candidate.unitName === "string" ? candidate.unitName.trim() : unit?.name ?? null;
    if (!unit && unitName) unit = resolveOrCreateUnit(unitName);
    const date = validDate(candidate.date) ? candidate.date : null;
    const amount = Number.isSafeInteger(candidate.amount) && Number(candidate.amount) >= 0 ? Number(candidate.amount) : null;
    const reportStatus = reportStatusFor(candidate, amount);
    const transactionType = candidate.type === "expense" ? "expense" : "income";
    const itemId = createSecureId();
    const line = Number.isSafeInteger(candidate.line) && Number(candidate.line) > 0 ? Number(candidate.line) : index + 1;
    const evidence = typeof candidate.source === "string" ? candidate.source : `Baris migrasi ${line}`;
    const sourceMessage: SourceMessage = {
      id: createSecureId(), importId: importId!, position: index, lineStart: line, lineEnd: line,
      timestamp: null, sender: null, text: evidence, hash: await sha256Hex(evidence)
    };
    const warnings = Array.isArray(candidate.issues) ? candidate.issues.filter((value): value is string => typeof value === "string") : [];
    if (!date) warnings.push("Tanggal lama tidak valid atau belum dikenali; periksa sebelum disetujui.");
    if (!unit) warnings.push("Unit lama tidak dapat dipetakan; pilih unit usaha sebelum disetujui.");
    if (candidate.approved) warnings.push("Status diperiksa pada aplikasi lama bukan berarti transaksi sudah diposting. Tinjau kembali sebelum menyetujui.");
    const key = date && unit ? `${date}|${unit.id}|${transactionType}` : "";
    const prior = key ? firstItemByKey.get(key) : undefined;
    const duplicateOf = prior && prior.amount === (reportStatus === "reported" ? amount : null) && prior.reportStatus === reportStatus ? prior.id : null;
    const inferredConflict = Boolean((prior && prior.reportStatus === "reported" && reportStatus === "reported" && prior.amount !== amount) || (candidate.duplicate && !duplicateOf));
    if (candidate.duplicate) warnings.push("Kandidat ditandai duplikat oleh aplikasi lama.");
    if (candidate.conflict || inferredConflict) warnings.push("Kandidat ditandai konflik atau berbeda nominal dari baris sebelumnya pada aplikasi lama.");
    const duplicate = Boolean(candidate.duplicate || duplicateOf);
    const details = Array.isArray(candidate.details)
      ? candidate.details.map((detail) => `${String(detail.label ?? "Rincian")}: ${detail.amount === null ? "kosong" : String(detail.amount)}`).join(" · ")
      : "";
    const item: ImportItem = {
      id: itemId, importId: importId!, sourceMessageId: sourceMessage.id, sourcePosition: index,
      reportDate: date, unitId: unit?.id ?? null, unitName: unit?.name ?? unitName,
      transactionType, amount: reportStatus === "reported" ? amount : null, reportStatus,
      reviewStatus: duplicate || candidate.conflict || inferredConflict || warnings.length || !date || !unit ? "needs_review" : "pending",
      confidence: 0.5, duplicateOf, conflict: Boolean(candidate.conflict || inferredConflict), warnings,
      evidenceText: evidence, description: details, createdAt: now, updatedAt: now
    };
    if (key && !firstItemByKey.has(key)) firstItemByKey.set(key, item);
    sourceMessages.push(sourceMessage);
    importItems.push(item);
  }

  const summary: InitializationSummary = {
    legacyRowsMigrated: legacyImportAlreadyExists ? 0 : importItems.length,
    defaultUnitsSeeded,
    migrationAlreadyCompleted: false,
    legacyPayloadUnreadable
  };

  await db.transaction(
    "rw",
    db.businessUnits, db.appSettings, db.whatsappImports, db.sourceMessages, db.importItems,
    async () => {
      // A second tab may have completed startup while this tab prepared the migration.
      if (await db.appSettings.get(MIGRATION_SETTING_KEY)) return;
      if (unitsToAdd.length) await db.businessUnits.bulkAdd(unitsToAdd);
      if (importRecord) {
        await db.whatsappImports.add(importRecord);
        if (sourceMessages.length) await db.sourceMessages.bulkAdd(sourceMessages);
        if (importItems.length) await db.importItems.bulkAdd(importItems);
      }
      await db.appSettings.put({
        key: MIGRATION_SETTING_KEY,
        value: JSON.stringify({ completedAt: now, migratedRows: importItems.length, sourceKey: LEGACY_STORAGE_KEY }),
        updatedAt: now
      });
    }
  );

  return summary;
}
