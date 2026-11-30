import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import { getReportData } from "./reportRepository";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.businessUnits.bulkAdd([
    {id:"u1",name:"Unit Satu",normalizedName:"unit satu",category:"Retail",aliases:[],isActive:true,createdAt:"",updatedAt:""},
    {id:"u2",name:"Unit Dua",normalizedName:"unit dua",category:"Jasa",aliases:[],isActive:true,createdAt:"",updatedAt:""}
  ]);
});

function tx(overrides: Record<string,unknown> = {}) {
  return {
    id: crypto.randomUUID(), importItemId:null, sourceMessageId:null, businessUnitId:"u1",
    reportDate:"2026-11-02", transactionType:"income", amount:100000,
    category:"Penjualan", paymentMethod:"Tunai", description:"Transaksi uji",
    createdAt:"2026-11-02T10:00:00.000Z",updatedAt:"2026-11-02T10:00:00.000Z",
    source:"manual",status:"confirmed",deletedAt:null,version:1,...overrides
  };
}

describe("report repository", () => {
  it("aggregates confirmed transactions by period, unit and category", async () => {
    await db.transactions.bulkAdd([
      tx(),
      tx({id:"t2",transactionType:"expense",amount:25000,category:"Operasional",reportDate:"2026-11-03"}),
      tx({id:"t3",businessUnitId:"u2",amount:50000,reportDate:"2026-12-01"})
    ] as never[]);
    const report = await getReportData({startDate:"2026-11-01",endDate:"2026-11-30"});
    expect(report.totals).toMatchObject({income:100000,expense:25000,net:75000,count:2,activeDays:2});
    expect(report.daily).toHaveLength(2);
    expect(report.monthly).toHaveLength(1);
    expect(report.yearly).toHaveLength(1);
    expect(report.units.find((unit)=>unit.unitId==="u1")?.income).toBe(100000);
    expect(report.categories.map((row)=>row.label)).toContain("Operasional");
  });

  it("excludes draft, void, archived and out-of-range records", async () => {
    await db.transactions.bulkAdd([
      tx(),
      tx({id:"draft",status:"draft"}),
      tx({id:"void",status:"void"}),
      tx({id:"archived",deletedAt:"2026-11-03T00:00:00.000Z"}),
      tx({id:"outside",reportDate:"2026-12-01"})
    ] as never[]);
    const report = await getReportData({startDate:"2026-11-01",endDate:"2026-11-30"});
    expect(report.totals.income).toBe(100000);
    expect(report.totals.count).toBe(1);
  });

  it("applies unit filter consistently, including the unit summary", async () => {
    await db.transactions.bulkAdd([
      tx(),
      tx({id:"t2",businessUnitId:"u2",amount:90000})
    ] as never[]);
    const report = await getReportData({startDate:"2026-11-01",endDate:"2026-11-30",unitId:"u2"});
    expect(report.totals.income).toBe(90000);
    expect(report.units).toHaveLength(1);
    expect(report.units[0].unitId).toBe("u2");
    expect(report.units[0].contribution).toBe(1);
  });

  it("rejects invalid date ranges", async () => {
    await expect(getReportData({startDate:"2026-11-30",endDate:"2026-11-01"})).rejects.toThrow("Rentang tanggal");
  });

  it("rejects aggregates that exceed JavaScript safe integer precision", async () => {
    await db.transactions.bulkAdd([
      tx({id:"large-1",amount:Number.MAX_SAFE_INTEGER}),
      tx({id:"large-2",amount:1})
    ] as never[]);
    await expect(getReportData({startDate:"2026-11-01",endDate:"2026-11-30"})).rejects.toThrow("batas angka aman");
  });
});
