import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../../lib/db";
import { createManualTransaction, lockPeriod, softDeleteTransaction, updateTransaction, voidTransaction } from "./transactionRepository";

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.businessUnits.add({
    id:"u1",name:"Unit Test",normalizedName:"unit test",category:"Test",aliases:[],isActive:true,createdAt:"",updatedAt:""
  });
});

const input = { businessUnitId:"u1", reportDate:"2026-11-30", transactionType:"income" as const, amount:125000, category:"Penjualan", paymentMethod:"Tunai", description:"Test transaksi" };

describe("transaction repository", () => {
  it("creates a manual confirmed transaction and audit event", async () => {
    const tx = await createManualTransaction(input);
    expect(tx.status).toBe("confirmed");
    expect(tx.source).toBe("manual");
    expect(await db.auditLogs.where("entityId").equals(tx.id).count()).toBe(1);
  });
  it("requires a reason for corrections", async () => {
    const tx = await createManualTransaction(input);
    await expect(updateTransaction(tx.id,{...input,amount:150000},"")).rejects.toThrow("Alasan koreksi wajib diisi");
  });
  it("soft deletes without removing the record", async () => {
    const tx = await createManualTransaction(input);
    await softDeleteTransaction(tx.id,"Salah input");
    const saved = await db.transactions.get(tx.id);
    expect(saved).toBeTruthy();
    expect((saved as {deletedAt:string|null}).deletedAt).toBeTruthy();
  });
  it("blocks changes inside a locked period", async () => {
    await lockPeriod("2026-11-01","2026-11-30","Tutup buku");
    await expect(createManualTransaction(input)).rejects.toThrow("terkunci");
  });
  it("voids a transaction without deleting it", async () => {
    const tx = await createManualTransaction(input);
    await voidTransaction(tx.id,"Transaksi batal");
    expect((await db.transactions.get(tx.id) as {status:string}).status).toBe("void");
  });
});
