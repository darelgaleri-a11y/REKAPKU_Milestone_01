import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import {
  createBusinessUnit,
  listBusinessUnits,
  normalizeUnitText,
  setBusinessUnitActive,
  updateBusinessUnit
} from "./unitRepository";

describe("unitRepository", () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it("normalizes spacing and case for unit matching", () => {
    expect(normalizeUnitText("  OMI   PUTRA ")).toBe("omi putra");
  });

  it("creates and lists a unit in IndexedDB", async () => {
    const created = await createBusinessUnit({
      name: "OMI Putra",
      category: "Penjualan",
      aliases: ["omi p", "OMI Putra", "omi p"]
    });

    const rows = await listBusinessUnits();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(created.id);
    expect(rows[0].aliases).toEqual(["omi p", "OMI Putra"]);
  });

  it("rejects duplicate names regardless of case", async () => {
    await createBusinessUnit({ name: "OMI Putra" });
    await expect(createBusinessUnit({ name: "omi PUTRA" })).rejects.toThrow(
      "Nama unit tersebut sudah terdaftar."
    );
  });

  it("updates a unit and can archive it without deleting history", async () => {
    const unit = await createBusinessUnit({ name: "Kantin" });
    const updated = await updateBusinessUnit(unit.id, {
      name: "Kantin Minum",
      category: "Retail",
      aliases: ["kantin"]
    });
    await setBusinessUnitActive(unit.id, false);

    const stored = await db.businessUnits.get(unit.id);
    expect(updated.name).toBe("Kantin Minum");
    expect(stored?.isActive).toBe(false);
  });
});
