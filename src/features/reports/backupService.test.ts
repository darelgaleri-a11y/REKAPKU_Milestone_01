import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import { createBackupPayload, parseBackupText, restoreBackupPayload } from "./backupService";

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
});
