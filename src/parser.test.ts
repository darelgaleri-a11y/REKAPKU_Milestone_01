import { describe, expect, it } from "vitest";
import { countReports, createId, parseChat } from "./parser";
import type { Unit } from "./parser";

const units: Unit[] = [
  { id: "omi-putra", name: "OMI PUTRA", aliases: ["OMI PUTRA"] },
  { id: "omi-putri", name: "OMI PUTRI", aliases: ["OMI PUTRI"] },
  { id: "kantin-minum-putra", name: "KANTIN MINUM PUTRA", aliases: ["KANTIN MINUM PUTRA"] },
  { id: "kantin-minum-putri", name: "KANTIN MINUM PUTRI", aliases: ["KANTIN MINUM PUTRI"] },
  { id: "londry-putra", name: "LONDRY PUTRA", aliases: ["LONDRY PUTRA", "LAUNDRY PUTRA"] },
  { id: "londry-putri", name: "LONDRY PUTRI", aliases: ["LONDRY PUTRI", "LAUNDRY PUTRI"] },
  { id: "kantin-mi", name: "KANTIN MI", aliases: ["KANTIN MI"] },
  { id: "galeri", name: "GALERI", aliases: ["GALERI"] }
];

const sample = `List UANG MASUK
rabu, 02 Desember 2026
1. OMI PUTRA:2.287.000
2. OMI PUTRI: 6.892.000
3. WARUNG:
4. KANTIN MINUM PUTRA
- pagi=2.000.000
- siang=1.350.000
- total=3.350.000
5. KANTIN MINUM PUTRI:3.400.000
6. KANTIN WADAI PUTRA:
7. KANTIN WADAI PUTRI:
8. LONDRY PUTRA
- TUNAI:100.000
- TABUNGAN:260.000
9. LONDRY PUTRI
- TUNAI:
- TABUNGAN:
10. KANTIN MI: 850.000
11. PANGKALAN GAS:
12. GALERI: 858.000`;

describe("WhatsApp numbered daily income report", () => {
  it("parses Indonesian date and all 12 numbered units", () => {
    const rows = parseChat(sample, units);
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ date: "2026-12-02", unitName: "OMI PUTRA", amount: 2287000, type: "income" });
    expect(rows[1].amount).toBe(6892000);
    expect(rows[2]).toMatchObject({ unitName: "WARUNG", amount: null });
    expect(rows[2].issues.join(" ")).toContain("jangan dianggap Rp0");
  });

  it("uses the explicit total instead of adding detail rows twice", () => {
    const rows = parseChat(sample, units);
    const kantin = rows.find((row) => row.unitName === "KANTIN MINUM PUTRA");
    expect(kantin?.amount).toBe(3350000);
    expect(kantin?.details).toEqual([
      { label: "pagi", amount: 2000000 },
      { label: "siang", amount: 1350000 },
      { label: "total", amount: 3350000 }
    ]);
    expect(kantin?.issues).toEqual([]);
  });

  it("sums cash and savings when there is no explicit total", () => {
    const rows = parseChat(sample, units);
    const laundry = rows.find((row) => row.unitName === "LONDRY PUTRA");
    expect(laundry?.amount).toBe(360000);
    expect(laundry?.details).toEqual([
      { label: "TUNAI", amount: 100000 },
      { label: "TABUNGAN", amount: 260000 }
    ]);
  });

  it("does not convert empty sub-items into zero", () => {
    const rows = parseChat(sample, units);
    const laundry = rows.find((row) => row.unitName === "LONDRY PUTRI");
    expect(laundry?.amount).toBeNull();
    expect(laundry?.details).toEqual([
      { label: "TUNAI", amount: null },
      { label: "TABUNGAN", amount: null }
    ]);
  });

  it("computes the known income total as Rp17,997,000", () => {
    const rows = parseChat(sample, units);
    const total = rows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
    expect(total).toBe(17997000);
  });

  it("keeps incomplete breakdowns from being treated as complete totals", () => {
    const rows = parseChat("List UANG MASUK\n02 Desember 2026\n1. LONDRY PUTRI\n- TUNAI:100.000\n- TABUNGAN:", units);
    expect(rows[0].amount).toBeNull();
    expect(rows[0].issues.join(" ")).toContain("Rincian belum lengkap");
  });

  it("keeps support for the earlier free-form single-unit message", () => {
    const rows = parseChat(
      "Tanggal laporan: 01/12/2026\nUnit: OMI PUTRA\nTotal pemasukan: Rp 1.500.000",
      units
    );
    expect(rows[0]).toMatchObject({ date: "2026-12-01", unitId: "omi-putra", amount: 1500000, type: "income" });
  });


  it("creates a local ID without requiring crypto.randomUUID", () => {
    const value = createId();
    expect(typeof value).toBe("string");
    expect(value.length).toBeGreaterThan(0);
  });


  it("imports two daily chats separated by a divider without mixing dates", () => {
    const batch = sample + "\n---\n" + "List UANG MASUK\nSelasa, 01 Desember 2026\n1. OMI PUTRA:1.914.000\n2. OMI PUTRI: 4.135.000\n3. WARUNG:\n4. KANTIN MINUM PUTRA\n- pagi=2.200.000\n- siang=1.050.000\n- total=3.250.000\n5. KANTIN MINUM PUTRI:2.000.000\n6. KANTIN WADAI PUTRA: 365.000\n7. KANTIN WADAI PUTRI:540.000\n8. LONDRY PUTRA\n- TUNAI:35.000\n- TABUNGAN:542.000\n9. LONDRY PUTRI\n- TUNAI:\n- TABUNGAN:\n10. KANTIN MI: 850.000\n11. PANGKALAN GAS:\n12. GALERI:";
    expect(countReports(batch)).toBe(2);
    const rows = parseChat(batch, units);
    expect(rows).toHaveLength(24);
    expect(rows.every((row) => row.date === "2026-12-01" || row.date === "2026-12-02")).toBe(true);
    expect(rows.find((row) => row.unitName === "OMI PUTRA" && row.date === "2026-12-01")?.amount).toBe(1914000);
    expect(rows.find((row) => row.unitName === "OMI PUTRA" && row.date === "2026-12-02")?.amount).toBe(2287000);
    const day1 = rows.filter((row) => row.date === "2026-12-01").reduce((sum, row) => sum + (row.amount ?? 0), 0);
    const day2 = rows.filter((row) => row.date === "2026-12-02").reduce((sum, row) => sum + (row.amount ?? 0), 0);
    expect(day1).toBe(13631000);
    expect(day2).toBe(17997000);
  });

  it("detects multiple chats pasted consecutively without divider lines", () => {
    const batch = sample + "\n" + "List UANG MASUK\nSelasa, 01 Desember 2026\n1. OMI PUTRA:1.914.000\n2. OMI PUTRI: 4.135.000\n3. WARUNG:\n4. KANTIN MINUM PUTRA\n- pagi=2.200.000\n- siang=1.050.000\n- total=3.250.000\n5. KANTIN MINUM PUTRI:2.000.000\n6. KANTIN WADAI PUTRA: 365.000\n7. KANTIN WADAI PUTRI:540.000\n8. LONDRY PUTRA\n- TUNAI:35.000\n- TABUNGAN:542.000\n9. LONDRY PUTRI\n- TUNAI:\n- TABUNGAN:\n10. KANTIN MI: 850.000\n11. PANGKALAN GAS:\n12. GALERI:";
    expect(countReports(batch)).toBe(2);
    const rows = parseChat(batch, units);
    expect(rows).toHaveLength(24);
    expect(rows.find((row) => row.unitName === "OMI PUTRI" && row.date === "2026-12-01")?.amount).toBe(4135000);
    expect(rows.find((row) => row.unitName === "OMI PUTRI" && row.date === "2026-12-02")?.amount).toBe(6892000);
  });

});
