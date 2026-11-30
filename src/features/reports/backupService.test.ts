import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import { createBackupPayload, decryptBackupText, encryptBackupPayload, parseBackupText, restoreBackupPayload } from "./backupService";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.businessUnits.add({
    id:"u1",name:"Unit Satu",normalizedName:"unit satu",category:"Retail",aliases:[],isActive:true,createdAt:"",updatedAt:""
  });


});

describe("backup service", () => {
  it("creates a backup with a SHA-256 checksum and parses it", async () => {
    const payload = await createBackupPayload();
    expect(payload.checksum).toMatch(/^[a-f0-9]{64}$/);
    const parsed = await parseBackupText(JSON.stringify(payload));
    expect(parsed.data.businessUnits).toHaveLength(1);
  });

  it("does not export a device session identifier in the backup", async () => {
    await db.appSettings.bulkPut([
      { key:"sync.deviceSessionId", value:"device-session-secret-marker", updatedAt:"2026-11-30T00:00:00.000Z" },
      { key:"sync.runLock", value:"9999999999999:temporary-lock-token", updatedAt:"2026-11-30T00:00:00.000Z" }
    ]);
    const payload = await createBackupPayload();
    expect(payload.schemaVersion).toBe(5);
    expect(payload.data.appSettings.some((row) => ["sync.deviceSessionId", "sync.runLock"].includes(String((row as {key:string}).key)))).toBe(false);
  });

  it("does not restore a device session identifier from a backup", async () => {
    const payload = await createBackupPayload();
    payload.data.appSettings.push(
      { key:"sync.deviceSessionId", value:"copied-session-id", updatedAt:"2026-11-30T00:00:00.000Z" },
      { key:"sync.runLock", value:"9999999999999:stale-lock", updatedAt:"2026-11-30T00:00:00.000Z" }
    );
    const canonical = JSON.stringify({ app:"REKAPKU", schemaVersion:5, data:payload.data });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
    payload.checksum = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2,"0")).join("");
    await restoreBackupPayload(payload);
    expect(await db.appSettings.get("sync.deviceSessionId")).toBeUndefined();
    expect(await db.appSettings.get("sync.runLock")).toBeUndefined();
  });

  it("rejects modified data when checksum no longer matches", async () => {
    const payload = await createBackupPayload();
    payload.data.businessUnits[0] = {
      ...(payload.data.businessUnits[0] as Record<string,unknown>), name:"Data telah diubah"
    };
    await expect(parseBackupText(JSON.stringify(payload))).rejects.toThrow("Checksum backup tidak cocok");
  });

  it("rejects invalid transaction rows before restore", async () => {
    const payload = await createBackupPayload();
    payload.data.transactions = [{id:"broken"}];
    await expect(parseBackupText(JSON.stringify(payload))).rejects.toThrow("transactions baris 1 tidak valid");
  });

  it("clears stale sync queues and conflicts when restoring a backup", async () => {
    const payload = await createBackupPayload();
    await db.syncOutbox.add({
      id:"transaction:stale:1", entityType:"transaction", entityId:"stale",
      operation:"upsert", baseVersion:0, payload:{}, status:"pending",
      attempts:0, lastError:null, createdAt:"", updatedAt:""
    });
    await db.syncConflicts.add({
      id:"transaction:stale", entityType:"transaction", entityId:"stale",
      localData:{}, remoteData:{}, baseVersion:0, remoteVersion:1,
      detectedAt:"", status:"open"
    });
    await restoreBackupPayload(payload);
    expect(await db.syncOutbox.count()).toBe(0);
    expect(await db.syncConflicts.count()).toBe(0);
  });

  it("restores all tables as a replacement inside one transaction", async () => {
    const payload = await createBackupPayload();
    await db.businessUnits.add({
      id:"u2",name:"Unit Dua",normalizedName:"unit dua",category:"Jasa",aliases:[],isActive:true,createdAt:"",updatedAt:""
    });
    await restoreBackupPayload(payload);
    expect(await db.businessUnits.count()).toBe(1);
    expect(await db.businessUnits.get("u1")).toBeTruthy();
    expect(await db.businessUnits.get("u2")).toBeUndefined();
  });
  it("encrypts and decrypts a backup using AES-GCM", async () => {
    const payload = await createBackupPayload();
    const encrypted = await encryptBackupPayload(payload, "correct horse battery staple");
    expect(encrypted).toContain("REKAPKU-ENCRYPTED-BACKUP");
    const restored = await decryptBackupText(encrypted, "correct horse battery staple");
    expect(restored.data.businessUnits).toHaveLength(1);
  });

  it("rejects an incorrect password for an encrypted backup", async () => {
    const payload = await createBackupPayload();
    const encrypted = await encryptBackupPayload(payload, "correct horse battery staple");
    await expect(decryptBackupText(encrypted, "incorrect password")).rejects.toThrow("Kata sandi salah");
  });

  it("rejects weak encryption passwords", async () => {
    const payload = await createBackupPayload();
    await expect(encryptBackupPayload(payload, "short")).rejects.toThrow("minimal 12 karakter");
  });

  it("rejects oversized backup input before parsing", async () => {
    await expect(parseBackupText(" ".repeat(50 * 1024 * 1024 + 1))).rejects.toThrow("melebihi batas 50 MB");
  });

  it("migrates a valid schema v3 backup without losing existing records", async () => {
    const legacyTables = ["businessUnits", "appSettings", "whatsappImports", "sourceMessages", "importItems", "transactions", "auditLogs", "periodLocks"] as const;
    const data = Object.fromEntries(legacyTables.map((name) => [name, name === "businessUnits" ? [{ id:"legacy-unit", name:"Unit Lama", normalizedName:"unit lama", isActive:true, category:"Retail", aliases:[], createdAt:"", updatedAt:"" }] : []]));
    const canonical = JSON.stringify({ app:"REKAPKU", schemaVersion:3, data });
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
    const checksum = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2,"0")).join("");
    const migrated = await parseBackupText(JSON.stringify({ app:"REKAPKU", schemaVersion:3, exportedAt:"2026-11-30T00:00:00.000Z", checksum, data }));
    expect(migrated.schemaVersion).toBe(5);
    expect(migrated.data.businessUnits).toHaveLength(1);
    expect(migrated.data.analysisRuns).toEqual([]);
    expect(migrated.data.analysisInsights).toEqual([]);
  });
  it("rejects modified encrypted ciphertext", async () => {
    const payload = await createBackupPayload();
    const encrypted = JSON.parse(await encryptBackupPayload(payload, "correct horse battery staple")) as Record<string, string | number>;
    encrypted.ciphertext = `${String(encrypted.ciphertext).slice(0, -4)}AAAA`;
    await expect(decryptBackupText(JSON.stringify(encrypted), "correct horse battery staple"))
      .rejects.toThrow("Kata sandi salah atau file backup terenkripsi rusak");
  });

  it("rejects malformed encrypted envelope fields", async () => {
    const malformed = JSON.stringify({
      app: "REKAPKU-ENCRYPTED-BACKUP", version: 1, cipher: "AES-256-GCM",
      kdf: "PBKDF2-SHA256", iterations: 310000, salt: "bad!", iv: "bad!", ciphertext: "bad!"
    });
    await expect(decryptBackupText(malformed, "correct horse battery staple"))
      .rejects.toThrow("Kata sandi salah atau file backup terenkripsi rusak");
  });

  it("rejects malformed source evidence rows before restore", async () => {
    const payload = await createBackupPayload();
    payload.data.sourceMessages = [{ id: "bad-message", importId: "missing-import" }];
    await expect(parseBackupText(JSON.stringify({
      ...payload,
      checksum: await (async () => {
        const canonical = JSON.stringify({ app: "REKAPKU", schemaVersion: 5, data: payload.data });
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
        return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      })()
    }))).rejects.toThrow("sourceMessages baris 1 tidak valid");
  });

  it("rejects excessively long backup passwords", async () => {
    const payload = await createBackupPayload();
    await expect(encryptBackupPayload(payload, "x".repeat(1025))).rejects.toThrow("terlalu panjang");
    await expect(decryptBackupText("{}", "x".repeat(1025))).rejects.toThrow("terlalu panjang");
  });

});
