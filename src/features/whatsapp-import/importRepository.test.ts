import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import { lockPeriod } from "../transactions/transactionRepository";
import { approveImportItem, createWhatsAppImport } from "./importRepository";
import type { BusinessUnit } from "../../types";

const unit: BusinessUnit = {
  id: "unit-1", name: "OMI Putra", normalizedName: "omi putra", category: "Retail",
  aliases: ["OMI Putra"], isActive: true, createdAt: "", updatedAt: ""
};
const header = "[29/11/2026, 08:15] Admin: ";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.businessUnits.add(unit);
});

describe("WhatsApp import repository", () => {
  it("does not mark income and expense with the same amount as duplicates", async () => {
    const result = await createWhatsAppImport(
      `${header}OMI Putra pendapatan Rp 100.000\n${header}OMI Putra pengeluaran Rp 100.000`,
      "uji.txt", [unit]
    );
    expect(result.items).toHaveLength(2);
    expect(result.items.every((item) => item.duplicateOf === null && !item.conflict)).toBe(true);
    expect(result.items.map((item) => item.transactionType)).toEqual(["income", "expense"]);
  });

  it("blocks approval for a locked reporting period", async () => {
    const result = await createWhatsAppImport(`${header}OMI Putra pendapatan Rp 100.000`, "uji.txt", [unit]);
    await lockPeriod("2026-11-01", "2026-11-30", "Tutup buku");
    await expect(approveImportItem(result.items[0].id)).rejects.toThrow("terkunci");
    expect(await db.transactions.count()).toBe(0);
  });

  it("is idempotent when an import item is approved more than once", async () => {
    const result = await createWhatsAppImport(`${header}OMI Putra pendapatan Rp 100.000`, "uji.txt", [unit]);
    const item = result.items[0];
    await approveImportItem(item.id);
    await approveImportItem(item.id);
    expect(await db.transactions.where("importItemId").equals(item.id).count()).toBe(1);
    expect((await db.importItems.get(item.id))?.reviewStatus).toBe("approved");
  });

  it("keeps an explicit zero report as a report marker without creating a zero-value transaction", async () => {
    const result = await createWhatsAppImport(`${header}OMI Putra pendapatan Rp 0`, "uji.txt", [unit]);
    expect(result.items[0].amount).toBe(0);
    await approveImportItem(result.items[0].id);
    expect((await db.importItems.get(result.items[0].id))?.reviewStatus).toBe("approved");
    expect(await db.transactions.count()).toBe(0);
  });
});
