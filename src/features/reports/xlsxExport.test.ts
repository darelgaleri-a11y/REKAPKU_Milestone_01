import { describe, expect, it } from "vitest";
import { createXlsxBlob } from "./xlsxExport";
import type { ReportData } from "./reportRepository";

const sample: ReportData = {
  filters:{startDate:"2026-11-01",endDate:"2026-11-30"},
  transactions:[{
    id:"t1",importItemId:null,sourceMessageId:null,date:"2026-11-02",unitId:"u1",unitName:"Unit Satu",type:"income",
    amount:125000,category:"Penjualan",paymentMethod:"Tunai",description:"Uji export",
    source:"Manual",status:"confirmed"
  }],
  totals:{income:125000,expense:25000,net:100000,count:2,activeDays:1,averageIncomePerActiveDay:125000},
  daily:[{key:"2026-11-02",label:"2026-11-02",income:125000,expense:25000,net:100000,count:2}],
  monthly:[{key:"2026-11",label:"2026-11",income:125000,expense:25000,net:100000,count:2}],
  yearly:[{key:"2026",label:"2026",income:125000,expense:25000,net:100000,count:2}],
  units:[{key:"u1",unitId:"u1",label:"Unit Satu",income:125000,expense:25000,net:100000,count:2,contribution:1}],
  categories:[{key:"Penjualan",label:"Penjualan",income:125000,expense:0,net:125000,count:1}],
  generatedAt:"2026-11-30T00:00:00.000Z"
};

describe("XLSX export", () => {
  it("creates a valid OOXML ZIP package with seven report sheets", async () => {
    const blob = createXlsxBlob(sample);
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([...bytes.slice(0,4)]).toEqual([0x50,0x4b,0x03,0x04]);
    const packageText = new TextDecoder().decode(bytes);
    for (const name of ["Ringkasan","Harian","Bulanan","Tahunan","Per Unit","Kategori","Transaksi"]) {
      expect(packageText).toContain(`name="${name}"`);
    }
  });
});
