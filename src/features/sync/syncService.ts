import { db } from "../../lib/db";
import { getCloudStatus, getSupabaseClient } from "../../lib/supabaseCloud";
import { countPendingSyncEntities, decideTransactionSync } from "./syncDecision";
import type { DeviceSession, SyncConflict, SyncOutboxItem, SyncSummary } from "./syncTypes";
import type { FinancialTransaction } from "../../types/transactions";
import type { BusinessUnit } from "../../types";

type RemoteTransaction = {
  id: string; organization_id: string; business_unit_id: string; occurred_on: string;
  type: "income" | "expense"; amount: number; category: string | null; payment_method: string | null;
  description: string | null; status: "draft" | "confirmed" | "void"; source_type: string;
  version: number; created_at: string; updated_at: string; deleted_at: string | null;
  idempotency_key?: string | null; created_by?: string | null;
};
type RemoteUnit = {
  id: string; organization_id: string; name: string; category: string | null;
  description: string | null; is_active: boolean; sort_order: number;
  created_at: string; updated_at: string;
};

const now = () => new Date().toISOString();
const isUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function asFinancialTransaction(value: FinancialTransaction | Record<string, unknown>): FinancialTransaction {
  const row = value as Record<string, unknown>;
  return {
    id: String(row.id),
    importItemId: (row.importItemId as string | null) ?? null,
    sourceMessageId: (row.sourceMessageId as string | null) ?? null,
    businessUnitId: String(row.businessUnitId),
    reportDate: String(row.reportDate),
    transactionType: row.transactionType === "expense" ? "expense" : "income",
    amount: Number(row.amount),
    category: String(row.category ?? ""),
    paymentMethod: String(row.paymentMethod ?? ""),
    description: String(row.description ?? ""),
    createdAt: String(row.createdAt ?? now()),
    updatedAt: String(row.updatedAt ?? row.createdAt ?? now()),
    source: row.source === "manual" ? "manual" : "whatsapp_import",
    status: row.status === "void" || row.status === "draft" ? row.status : "confirmed",
    deletedAt: (row.deletedAt as string | null) ?? null,
    version: Number(row.version ?? 1),
    syncBaseVersion: Number(row.syncBaseVersion ?? 0)
  };
}

export function buildRemoteTransactionPayload(tx: FinancialTransaction, organizationId: string, userId: string, version: number, createdBy: string | null = userId, createdAt = tx.createdAt) {
  return {
    id: tx.id, organization_id: organizationId, business_unit_id: tx.businessUnitId,
    occurred_on: tx.reportDate, type: tx.transactionType, amount: tx.amount,
    category: tx.category || null, payment_method: tx.paymentMethod || null,
    // Imported descriptions may be copied from WhatsApp evidence; keep them local-only.
    description: tx.source === "manual" ? (tx.description || null) : null, status: tx.status,
    source_type: tx.source === "manual" ? "manual" : "whatsapp",
    // Source message and import references stay local. Raw WhatsApp evidence is not synced.
    import_id: null, import_item_id: null, source_message_id: null,
    idempotency_key: tx.id, version, created_by: createdBy, updated_by: userId,
    created_at: createdAt, updated_at: now(), deleted_at: tx.deletedAt
  };
}

function fromRemoteTransaction(row: RemoteTransaction): FinancialTransaction {
  return {
    id: row.id, importItemId: null, sourceMessageId: null,
    businessUnitId: row.business_unit_id, reportDate: row.occurred_on,
    transactionType: row.type, amount: Number(row.amount), category: row.category ?? "",
    paymentMethod: row.payment_method ?? "", description: row.description ?? "",
    createdAt: row.created_at, updatedAt: row.updated_at,
    source: row.source_type === "manual" ? "manual" : "whatsapp_import",
    status: row.status, deletedAt: row.deleted_at, version: row.version,
    syncBaseVersion: row.version
  };
}

/** Compare only fields intentionally synchronized to PostgreSQL. */
export function remoteTransactionMatchesLocal(tx: FinancialTransaction, remote: RemoteTransaction): boolean {
  const expectedDescription = tx.source === "manual" ? (tx.description || null) : null;
  return remote.id === tx.id &&
    remote.business_unit_id === tx.businessUnitId &&
    remote.occurred_on === tx.reportDate &&
    remote.type === tx.transactionType &&
    Number(remote.amount) === tx.amount &&
    (remote.category ?? null) === (tx.category || null) &&
    (remote.payment_method ?? null) === (tx.paymentMethod || null) &&
    (remote.description ?? null) === expectedDescription &&
    remote.status === tx.status &&
    (remote.deleted_at ?? null) === (tx.deletedAt ?? null) &&
    remote.source_type === (tx.source === "manual" ? "manual" : "whatsapp");
}

async function getIdentity() {
  const status = await getCloudStatus();
  if (!status.configured) throw new Error("Supabase belum dikonfigurasi.");
  if (!status.authenticated || !status.organizationId) throw new Error("Login Supabase diperlukan sebelum sinkronisasi.");
  if (!["owner", "admin", "reviewer", "inputter", "viewer"].includes(status.role ?? "")) {
    throw new Error("Role akun tidak dikenali.");
  }
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sesi login tidak valid. Silakan login kembali.");
  return { supabase, userId: data.user.id, organizationId: status.organizationId, role: status.role ?? "viewer" };
}

async function registerDevice(supabase: ReturnType<typeof getSupabaseClient>, userId: string): Promise<string> {
  const setting = await db.appSettings.get("sync.deviceSessionId");
  let deviceId = setting?.value ?? "";
  if (deviceId && !isUuid(deviceId)) deviceId = "";
  if (deviceId) {
    const { data, error } = await supabase.from("device_sessions").select("id,revoked_at")
      .eq("id", deviceId).eq("user_id", userId).maybeSingle();
    if (error) throw new Error(`Status perangkat gagal diperiksa: ${error.message}`);
    if (data && data.revoked_at) throw new Error("Sesi perangkat ini telah dicabut. Logout lalu login kembali untuk mendaftarkan sesi baru.");
    else if (!data) throw new Error("Sesi perangkat tidak ditemukan. Logout lalu login kembali.");
    else if (data) {
      const { error: updateError } = await supabase.rpc("touch_rekapku_device_session", { p_session_id: deviceId });
      if (updateError) throw new Error(`Sesi perangkat tidak aktif. Logout lalu login kembali: ${updateError.message}`);
      return deviceId;
    }
  }
  deviceId = crypto.randomUUID();
  const label = `${navigator.platform || "Perangkat"} · ${navigator.userAgent.includes("Android") ? "Android" : navigator.userAgent.includes("iPhone") ? "iOS" : "Browser"}`.slice(0, 100);
  const { error } = await supabase.from("device_sessions").insert({
    id: deviceId, user_id: userId, device_label: label, last_seen_at: now()
  });
  if (error) throw new Error(`Perangkat tidak dapat didaftarkan: ${error.message}`);
  await db.appSettings.put({ key: "sync.deviceSessionId", value: deviceId, updatedAt: now() });
  return deviceId;
}


async function fetchOrganizationRows(
  supabase: ReturnType<typeof getSupabaseClient>,
  tableName: "business_units" | "transactions",
  organizationId: string
): Promise<Record<string, unknown>[]> {
  const all: Record<string, unknown>[] = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(tableName).select("*")
      .eq("organization_id", organizationId).order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Data ${tableName} gagal dibaca: ${error.message}`);
    const rows = (data ?? []) as Record<string, unknown>[];
    all.push(...rows);
    if (rows.length < pageSize) break;
    if (all.length > 100_000) throw new Error("Data cloud melewati batas sinkronisasi 100.000 baris. Hubungi admin.");
  }
  return all;
}

async function syncUnits(supabase: ReturnType<typeof getSupabaseClient>, organizationId: string) {
  const local = await db.businessUnits.toArray();
  const remote = await fetchOrganizationRows(supabase, "business_units", organizationId) as unknown as RemoteUnit[];
  const remoteById = new Map(remote.map((row) => [row.id, row]));
  let pushed = 0, pulled = 0, conflicts = 0, failed = 0;
  for (const unit of local) {
    if (!isUuid(unit.id)) { failed++; continue; }
    const found = remoteById.get(unit.id);
    const payload = {
      id: unit.id, organization_id: organizationId, name: unit.name,
      category: unit.category || null, description: null, is_active: unit.isActive,
      sort_order: 0, updated_at: unit.updatedAt
    };
    if (!found) {
      const { error: insertError } = await supabase.from("business_units").insert(payload);
      if (insertError) throw new Error(`Unit "${unit.name}" gagal dikirim: ${insertError.message}`);
      pushed++;
      continue;
    }
    const differs = unit.name !== found.name || unit.category !== (found.category ?? "") || unit.isActive !== found.is_active;
    if (differs) {
      // Unit rows have no server version column yet. Never pick a winner by device clock;
      // require an explicit local-vs-cloud decision whenever their values differ.
      await saveConflict("business_unit", unit.id, unit as unknown as Record<string, unknown>, found as unknown as Record<string, unknown>, 0, 0);
      conflicts++;
    }
  }
  for (const found of remote) {
    if (!local.some((unit) => unit.id === found.id)) {
      await db.businessUnits.add({
        id: found.id, name: found.name,
        normalizedName: found.name.normalize("NFKC").trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " "),
        category: found.category ?? "", aliases: [], isActive: found.is_active,
        createdAt: found.created_at, updatedAt: found.updated_at
      });
      pulled++;
    }
  }
  return { pushed, pulled, conflicts, failed };
}

async function saveConflict(
  entityType: "transaction" | "business_unit",
  entityId: string,
  localData: Record<string, unknown>,
  remoteData: Record<string, unknown>,
  baseVersion: number,
  remoteVersion: number
) {
  const existing = await db.syncConflicts.where("[entityType+entityId]")
    .equals([entityType, entityId]).filter((item) => item.status === "open").first();
  const conflict: SyncConflict = {
    id: existing?.id ?? `${entityType}:${entityId}:${crypto.randomUUID()}`,
    entityType, entityId, localData, remoteData,
    baseVersion, remoteVersion, detectedAt: now(), status: "open"
  };
  await db.syncConflicts.put(conflict);
}

async function ensureTransactionOutbox() {
  const transactions = await db.transactions.toArray();
  for (const raw of transactions) {
    const tx = asFinancialTransaction(raw as unknown as Record<string, unknown>);
    const baseVersion = Number(tx.syncBaseVersion ?? 0);
    if (tx.version <= baseVersion) continue;
    const id = `transaction:${tx.id}:${tx.version}`;
    const existing = await db.syncOutbox.get(id);
    if (!existing || existing.status === "failed") {
      const item: SyncOutboxItem = {
        id, entityType: "transaction", entityId: tx.id, operation: "upsert",
        baseVersion, payload: tx as unknown as Record<string, unknown>,
        status: "pending", attempts: existing?.attempts ?? 0,
        lastError: null, createdAt: existing?.createdAt ?? now(), updatedAt: now()
      };
      await db.syncOutbox.put(item);
    }
  }
}

async function setOutboxState(entityId: string, status: SyncOutboxItem["status"], lastError: string | null = null) {
  await db.syncOutbox.where("entityId").equals(entityId).modify((item) => {
    item.status = status;
    item.lastError = lastError;
    item.updatedAt = now();
  });
}

async function syncTransactions(
  supabase: ReturnType<typeof getSupabaseClient>,
  organizationId: string,
  userId: string
) {
  const remoteRows = await fetchOrganizationRows(supabase, "transactions", organizationId) as unknown as RemoteTransaction[];
  const remoteById = new Map(remoteRows.map((row) => [row.id, row]));
  const localRows = await db.transactions.toArray();
  let pushed = 0, pulled = 0, conflicts = 0, failed = 0;
  await ensureTransactionOutbox();

  for (const raw of localRows) {
    const tx = asFinancialTransaction(raw as unknown as Record<string, unknown>);
    if (!isUuid(tx.id) || !isUuid(tx.businessUnitId)) {
      failed++;
      await db.syncOutbox.where("entityId").equals(tx.id).modify((item) => {
        item.status = "failed";
        item.attempts += 1;
        item.lastError = "ID transaksi atau unit bukan UUID yang didukung Supabase.";
        item.updatedAt = now();
      });
      continue;
    }
    const remote = remoteById.get(tx.id) ?? null;
    const localVersion = Number(tx.version ?? 1);
    const baseVersion = Number(tx.syncBaseVersion ?? 0);
    // Recover an acknowledged write when the server committed it but the browser
    // lost the response. Matching synchronized fields + a non-older server version
    // makes the retry idempotent instead of creating a false conflict.
    if (remote && remote.version >= localVersion && remoteTransactionMatchesLocal(tx, remote)) {
      await db.transactions.put({ ...tx, version: remote.version, syncBaseVersion: remote.version, updatedAt: remote.updated_at });
      await setOutboxState(tx.id, "synced");
      continue;
    }
    const decision = decideTransactionSync(localVersion, baseVersion, remote?.version ?? null);
    if (decision === "unchanged") {
      if (remote && !remoteTransactionMatchesLocal(tx, remote)) {
        await saveConflict("transaction", tx.id, tx as unknown as Record<string, unknown>, remote as unknown as Record<string, unknown>, baseVersion, remote.version);
        await setOutboxState(tx.id, "conflict", "Isi data cloud berbeda meskipun nomor versinya sama.");
        conflicts++;
      } else {
        await setOutboxState(tx.id, "synced");
      }
      continue;
    }
    if (decision === "pull" && remote) {
      await db.transactions.put(fromRemoteTransaction(remote));
      await setOutboxState(tx.id, "synced");
      pulled++;
      continue;
    }
    if (decision === "conflict" && remote) {
      await saveConflict("transaction", tx.id, tx as unknown as Record<string, unknown>, remote as unknown as Record<string, unknown>, baseVersion, remote.version);
      await db.syncOutbox.where("entityId").equals(tx.id).modify({ status: "conflict", updatedAt: now(), lastError: "Versi cloud berubah sejak sinkronisasi terakhir." });
      conflicts++;
      continue;
    }
    if (decision === "push") {
      const nextVersion = remote ? remote.version + 1 : 1;
      const payload = buildRemoteTransactionPayload(tx, organizationId, userId, nextVersion, remote ? (remote.created_by ?? null) : userId, remote?.created_at ?? tx.createdAt);
      let writeError: { message: string } | null = null;
      if (!remote) {
        const result = await supabase.from("transactions").insert(payload).select("id").single();
        writeError = result.error;
      } else {
        const result = await supabase.from("transactions").update(payload)
          .eq("id", tx.id).eq("organization_id", organizationId).eq("version", remote.version).select("id");
        writeError = result.error;
        if (!writeError && !result.data?.length) {
          await saveConflict("transaction", tx.id, tx as unknown as Record<string, unknown>, remote as unknown as Record<string, unknown>, baseVersion, remote.version);
          await setOutboxState(tx.id, "conflict", "Versi cloud berubah saat transaksi dikirim.");
          conflicts++;
          continue;
        }
      }
      if (writeError) {
        failed++;
        await db.syncOutbox.where("entityId").equals(tx.id).modify((item) => {
          item.status = "failed"; item.attempts += 1; item.lastError = writeError!.message; item.updatedAt = now();
        });
        continue;
      }
      await db.transactions.put({ ...tx, version: nextVersion, syncBaseVersion: nextVersion, updatedAt: now() });
      await setOutboxState(tx.id, "synced");
      pushed++;
    }
  }

  for (const remote of remoteRows) {
    if (localRows.some((row) => row.id === remote.id)) continue;
    await db.transactions.add(fromRemoteTransaction(remote));
    pulled++;
  }
  return { pushed, pulled, conflicts, failed };
}

async function acquireSyncLock(): Promise<() => Promise<void>> {
  const key = "sync.runLock";
  const token = crypto.randomUUID();
  const expiresAt = Date.now() + 10 * 60 * 1000;
  await db.transaction("rw", db.appSettings, async () => {
    const current = await db.appSettings.get(key);
    const currentExpiry = current ? Number(current.value.split(":", 1)[0]) : 0;
    if (current && Number.isFinite(currentExpiry) && currentExpiry > Date.now()) {
      throw new Error("Sinkronisasi sedang berjalan di tab atau perangkat ini. Tunggu hingga selesai.");
    }
    await db.appSettings.put({ key, value: `${expiresAt}:${token}`, updatedAt: now() });
  });
  return async () => {
    await db.transaction("rw", db.appSettings, async () => {
      const current = await db.appSettings.get(key);
      if (current?.value === `${expiresAt}:${token}`) await db.appSettings.delete(key);
    });
  };
}

export async function runCloudSync(): Promise<SyncSummary> {
  const release = await acquireSyncLock();
  try {
    const { supabase, userId, organizationId, role } = await getIdentity();
    if (!["owner", "admin"].includes(role)) throw new Error("Sinkronisasi cloud saat ini hanya tersedia untuk role owner/admin.");
    await registerDevice(supabase, userId);
    const unitResult = await syncUnits(supabase, organizationId);
    const txResult = await syncTransactions(supabase, organizationId, userId);
    const lastSyncedAt = now();
    await db.appSettings.put({ key: "sync.lastSyncedAt", value: lastSyncedAt, updatedAt: lastSyncedAt });
    const pending = await db.syncOutbox.where("status").anyOf(["pending", "failed", "conflict"]).count();
    return {
      pushed: unitResult.pushed + txResult.pushed,
      pulled: unitResult.pulled + txResult.pulled,
      conflicts: unitResult.conflicts + txResult.conflicts,
      failed: unitResult.failed + txResult.failed, pending, lastSyncedAt
    };
  } finally {
    await release();
  }
}

export async function listSyncConflicts(): Promise<SyncConflict[]> {
  return db.syncConflicts.where("status").equals("open").reverse().sortBy("detectedAt");
}
export async function getSyncSummary(): Promise<{ pending: number; conflicts: number; lastSyncedAt: string | null }> {
  const [transactions, outbox, conflicts, last] = await Promise.all([
    db.transactions.toArray(),
    db.syncOutbox.toArray(),
    db.syncConflicts.where("status").equals("open").count(),
    db.appSettings.get("sync.lastSyncedAt")
  ]);
  return { pending: countPendingSyncEntities(transactions, outbox), conflicts, lastSyncedAt: last?.value ?? null };
}

export async function resolveTransactionConflict(conflictId: string, resolution: "local" | "remote"): Promise<void> {
  const conflict = await db.syncConflicts.get(conflictId);
  if (!conflict || conflict.status !== "open" || conflict.entityType !== "transaction") throw new Error("Konflik tidak ditemukan.");
  const { supabase, userId, organizationId } = await getIdentity();
  if (resolution === "remote") {
    const remote = conflict.remoteData as unknown as RemoteTransaction;
    await db.transactions.put(fromRemoteTransaction(remote));
    await db.syncOutbox.where("entityId").equals(conflict.entityId).modify({ status: "synced", updatedAt: now() });
  } else {
    const local = asFinancialTransaction(conflict.localData);
    const remote = conflict.remoteData as unknown as RemoteTransaction;
    const nextVersion = remote.version + 1;
    const payload = buildRemoteTransactionPayload(local, organizationId, userId, nextVersion, remote.created_by ?? null, remote.created_at);
    const { data, error } = await supabase.from("transactions").update(payload)
      .eq("id", local.id).eq("organization_id", organizationId).eq("version", remote.version).select("id");
    if (error) throw new Error(`Resolusi konflik gagal: ${error.message}`);
    if (!data?.length) throw new Error("Data cloud berubah lagi. Jalankan sinkronisasi ulang sebelum memilih resolusi.");
    await db.transactions.put({ ...local, version: nextVersion, syncBaseVersion: nextVersion, updatedAt: now() });
    await db.syncOutbox.where("entityId").equals(conflict.entityId).modify({ status: "synced", updatedAt: now(), lastError: null });
  }
  await db.syncConflicts.update(conflictId, { status: resolution === "local" ? "resolved_local" : "resolved_remote" });
}

export async function listDeviceSessions(): Promise<DeviceSession[]> {
  const { supabase, userId } = await getIdentity();
  const { data, error } = await supabase.from("device_sessions").select("id,user_id,device_label,last_seen_at,revoked_at,created_at")
    .eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw new Error(`Daftar perangkat gagal dibaca: ${error.message}`);
  return (data ?? []) as DeviceSession[];
}

export async function revokeDeviceSession(sessionId: string): Promise<void> {
  const { supabase } = await getIdentity();
  const { error } = await supabase.rpc("revoke_rekapku_device_session", { p_session_id: sessionId });
  if (error) throw new Error(`Perangkat gagal dicabut: ${error.message}`);
}

export async function getLocalSyncMetadata() {
  const [last, transactions, outbox, conflicts] = await Promise.all([
    db.appSettings.get("sync.lastSyncedAt"),
    db.transactions.toArray(),
    db.syncOutbox.toArray(),
    db.syncConflicts.where("status").equals("open").count()
  ]);
  return { lastSyncedAt: last?.value ?? null, pending: countPendingSyncEntities(transactions, outbox), conflicts };
}


export async function resolveBusinessUnitConflict(conflictId: string, resolution: "local" | "remote"): Promise<void> {
  const conflict = await db.syncConflicts.get(conflictId);
  if (!conflict || conflict.status !== "open" || conflict.entityType !== "business_unit") {
    throw new Error("Konflik unit tidak ditemukan.");
  }
  const { supabase, organizationId } = await getIdentity();
  const local = conflict.localData as unknown as BusinessUnit;
  const remote = conflict.remoteData as unknown as RemoteUnit;
  if (resolution === "remote") {
    await db.businessUnits.put({
      ...local, id: remote.id, name: remote.name,
      normalizedName: remote.name.normalize("NFKC").trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " "),
      category: remote.category ?? "", isActive: remote.is_active, updatedAt: remote.updated_at
    });
  } else {
    const stamp = now();
    const { data, error } = await supabase.from("business_units").update({
      name: local.name, category: local.category || null, is_active: local.isActive,
      updated_at: stamp
    }).eq("id", local.id).eq("organization_id", organizationId).eq("updated_at", remote.updated_at).select("id");
    if (error) throw new Error(`Resolusi konflik unit gagal: ${error.message}`);
    if (!data?.length) throw new Error("Data unit cloud berubah lagi. Sinkronkan ulang sebelum memilih resolusi.");
    await db.businessUnits.update(local.id, { updatedAt: stamp });
  }
  await db.syncConflicts.update(conflictId, { status: resolution === "local" ? "resolved_local" : "resolved_remote" });
}
