import { describe, expect, it } from "vitest";
import type { BusinessUnit } from "../../types";
import { parseWhatsAppText } from "./parser";

const units: BusinessUnit[] = [
  { id: "unit-1", name: "OMI Putra", normalizedName: "omi putra", category: "Retail", aliases: [], isActive: true, createdAt: "", updatedAt: "" },
  { id: "unit-2", name: "OMI Putri", normalizedName: "omi putri", category: "Retail", aliases: [], isActive: true, createdAt: "", updatedAt: "" }
];

describe("WhatsApp parser", () => {
  it("parses WhatsApp export headers and Rupiah amount", () => {
    const result = parseWhatsAppText("[29/11/2026, 08:15] Admin: OMI Putra pendapatan Rp 1.250.000", units);
    expect(result.messages).toHaveLength(1);
    expect(result.items[0].unitId).toBe("unit-1");
    expect(result.items[0].reportDate).toBe("2026-11-29");
    expect(result.items[0].amount).toBe(1250000);
  });

  it("distinguishes LIBUR from zero income", () => {
    const result = parseWhatsAppText("OMI Putri LIBUR", units);
    expect(result.items[0].reportStatus).toBe("holiday");
    expect(result.items[0].amount).toBeNull();
  });

  it("does not invent date or unit when they are missing", () => {
    const result = parseWhatsAppText("Pendapatan Rp 250.000", units);
    expect(result.items[0].unitId).toBeNull();
    expect(result.items[0].reportDate).toBeNull();
    expect(result.items[0].reviewStatus).toBe("needs_review");
  });

  it("supports multiline WhatsApp messages", () => {
    const result = parseWhatsAppText("[29/11/2026, 08:15] Admin: OMI Putra\nPendapatan Rp 1.250.000", units);
    expect(result.messages[0].text).toContain("Pendapatan");
    expect(result.items).toHaveLength(1);
    expect(result.items[0].unitId).toBe("unit-1");
    expect(result.items[0].amount).toBe(1250000);
  });

  it("parses the List UANG MASUK report, totals detail rows once and recommends unknown units", () => {
    const report = `List UANG MASUK
Senin, 30 November 2026
1. OMI PUTRA:
2. OMI PUTRI: 6.282.000
3. WARUNG:
4. KANTIN MINUM PUTRA
- pagi=2.050.000
- siang=1.200.000
- total=3.250.000
5. KANTIN MINUM PUTRI:3.600.000
6. KANTIN WADAI PUTRA: 216.000
7. KANTIN WADAI PUTRI:320.00
8. LONDRY PUTRA
- TUNAI:75.000
- TABUNGAN:208.000
9. LONDRY PUTRI
- TUNAI:
- TABUNGAN:
10. KANTIN MI: 1.100.000
11. PANGKALAN GAS:
12. GALERI: 185.000`;
    const result = parseWhatsAppText(report, units);
    expect(result.items).toHaveLength(12);
    expect(result.items[0].reportDate).toBe("2026-11-30");
    expect(result.items.find((item) => item.unitName === "OMI Putri")?.amount).toBe(6282000);
    expect(result.items.find((item) => item.unitName === "KANTIN MINUM PUTRA")?.amount).toBe(3250000);
    expect(result.items.find((item) => item.unitName === "LONDRY PUTRA")?.amount).toBe(283000);
    expect(result.items.find((item) => item.unitName === "KANTIN WADAI PUTRI")?.amount).toBe(320000);
    expect(result.items.find((item) => item.unitName === "KANTIN WADAI PUTRI")?.warnings.join(" ")).toContain("Format nominal");
    expect(result.items.find((item) => item.unitName === "KANTIN MINUM PUTRA")?.unitId).toBeNull();
    expect(result.items.find((item) => item.unitName === "OMI Putra")?.unitId).toBe("unit-1");
    expect(result.items.find((item) => item.unitName === "OMI Putra")?.reportStatus).toBe("missing");
  });

  it("does not create an unknown unit automatically", () => {
    const result = parseWhatsAppText("List UANG MASUK\nSenin, 30 November 2026\n1. WARUNG: 100.000", units);
    expect(result.items[0].unitId).toBeNull();
    expect(result.items[0].unitName).toBe("WARUNG");
    expect(result.items[0].warnings.join(" ")).toContain("konfirmasi sebelum dibuat");
  });
});
