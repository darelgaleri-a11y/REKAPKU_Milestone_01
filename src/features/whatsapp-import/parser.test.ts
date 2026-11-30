import { describe, expect, it } from "vitest";
import type { BusinessUnit } from "../../types";
import { parseWhatsAppText } from "./parser";

const units: BusinessUnit[] = [{
  id: "unit-1", name: "OMI Putra", normalizedName: "omi putra",
  category: "Retail", aliases: ["omi p", "putra"], isActive: true,
  createdAt: "", updatedAt: ""
}, {
  id: "unit-2", name: "OMI Putri", normalizedName: "omi putri",
  category: "Retail", aliases: ["omi wanita"], isActive: true,
  createdAt: "", updatedAt: ""
}];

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
});
