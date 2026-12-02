import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { initializeAppDatabase } from "./legacyMigration";

const legacyPayload = {
  units: [{ id: "omi-putra", name: "OMI PUTRA", aliases: ["OMI PUTRA"] }],
  rows: [{
    id: "legacy-row-1", date: "2026-11-29", unitId: "omi-putra", unitName: "OMI PUTRA",
    type: "income", amount: 125000, details: [], special: null,
    source: "OMI PUTRA pendapatan Rp 125.000", line: 1, issues: [],
    duplicate: false, conflict: false, approved: true
  }]
};

function memoryStorage(value: string | null) {
  let saved = value;
  return {
    getItem: (_key: string) => saved,
    value: () => saved
  };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe("legacy localStorage migration", () => {
  it("moves old rows into review without posting them to the ledger or deleting the source", async () => {
    const source = JSON.stringify(legacyPayload);
    const storage = memoryStorage(source);
    const result = await initializeAppDatabase(storage);
    const items = await db.importItems.toArray();

    expect(result.legacyRowsMigrated).toBe(1);
    expect(items).toHaveLength(1);
    expect(items[0].reviewStatus).toBe("needs_review");
    expect(items[0].warnings.join(" ")).toContain("bukan berarti transaksi sudah diposting");
    expect(await db.transactions.count()).toBe(0);
    expect(storage.value()).toBe(source);
    expect((await db.businessUnits.toArray())[0].id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it("does not migrate the same source twice", async () => {
    const storage = memoryStorage(JSON.stringify(legacyPayload));
    await initializeAppDatabase(storage);
    const second = await initializeAppDatabase(storage);
    expect(second.migrationAlreadyCompleted).toBe(true);
    expect(await db.importItems.count()).toBe(1);
  });

  it("does not duplicate the legacy import if an older backup restores without the migration marker", async () => {
    const storage = memoryStorage(JSON.stringify(legacyPayload));
    await initializeAppDatabase(storage);
    await db.appSettings.delete("migration.legacyLocalStorage.v1");
    const second = await initializeAppDatabase(storage);
    expect(second.legacyRowsMigrated).toBe(0);
    expect(await db.whatsappImports.count()).toBe(1);
    expect(await db.importItems.count()).toBe(1);
  });

  it("seeds the original starter units on a fresh install", async () => {
    const result = await initializeAppDatabase(memoryStorage(null));
    expect(result.defaultUnitsSeeded).toBe(12);
    expect(await db.businessUnits.count()).toBe(12);
  });
});
