import { db } from "../../lib/db";
import type { BusinessUnit } from "../../types";
import type { LedgerTransaction } from "../../types/import";
import type { FinancialTransaction } from "../../types/transactions";

export type ReportFilters = { startDate: string; endDate: string; unitId?: string; unitName?: string };
export type ReportTransaction = {
  id: string; importItemId: string | null; sourceMessageId: string | null;
  date: string; unitId: string; unitName: string;
  type: "income" | "expense"; amount: number; category: string;
  paymentMethod: string; description: string; source: string; status: string;
};
export type ReportBucket = {
  key: string; label: string; income: number; expense: number; net: number; count: number;
};
export type UnitReport = ReportBucket & { unitId: string; contribution: number };
export type ReportData = {
  filters: ReportFilters;
  transactions: ReportTransaction[];
  totals: { income: number; expense: number; net: number; count: number; activeDays: number; averageIncomePerActiveDay: number };
  daily: ReportBucket[];
  monthly: ReportBucket[];
  yearly: ReportBucket[];
  units: UnitReport[];
  categories: ReportBucket[];
  generatedAt: string;
};
type StoredTransaction = FinancialTransaction | LedgerTransaction;

function safeAdd(total: number, amount: number): number {
  const next = total + amount;
  if (!Number.isSafeInteger(next)) throw new Error("Total laporan melewati batas angka aman. Pecah periode laporan agar hasil tetap akurat.");
  return next;
}
function groupRows(
  rows: ReportTransaction[],
  getKey: (row: ReportTransaction) => string,
  getLabel: (row: ReportTransaction) => string
): ReportBucket[] {
  const grouped = new Map<string, ReportBucket>();
  for (const row of rows) {
    const key = getKey(row);
    const current = grouped.get(key) ?? { key, label: getLabel(row), income: 0, expense: 0, net: 0, count: 0 };
    if (row.type === "income") current.income = safeAdd(current.income, row.amount);
    else current.expense = safeAdd(current.expense, row.amount);
    current.count += 1;
    current.net = current.income - current.expense;
    if (!Number.isSafeInteger(current.net)) throw new Error("Selisih laporan melewati batas angka aman.");
    grouped.set(key, current);
  }
  return [...grouped.values()].sort((a,b) => a.key.localeCompare(b.key));
}

export async function getReportData(filters: ReportFilters): Promise<ReportData> {
  if (!filters.startDate || !filters.endDate || !/^\d{4}-\d{2}-\d{2}$/.test(filters.startDate) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(filters.endDate) || filters.endDate < filters.startDate) {
    throw new Error("Rentang tanggal laporan tidak valid.");
  }
  const [stored, allUnits] = await Promise.all([
    db.transactions.toArray() as Promise<StoredTransaction[]>,
    db.businessUnits.toArray()
  ]);
  const unitMap = new Map<string, BusinessUnit>(allUnits.map((unit) => [unit.id, unit]));
  const unitsForReport = filters.unitId ? allUnits.filter((unit) => unit.id === filters.unitId) : allUnits;
  const transactions: ReportTransaction[] = stored
    .filter((row) => row.status === "confirmed" && !("deletedAt" in row && row.deletedAt))
    .filter((row) => row.reportDate >= filters.startDate && row.reportDate <= filters.endDate)
    .filter((row) => !filters.unitId || row.businessUnitId === filters.unitId)
    .filter((row) => Number.isSafeInteger(row.amount) && row.amount > 0)
    .map((row) => {
      const extended = row as FinancialTransaction;
      return {
        id: row.id, importItemId: row.importItemId ?? null,
        sourceMessageId: row.sourceMessageId ?? null,
        date: row.reportDate, unitId: row.businessUnitId,
        unitName: unitMap.get(row.businessUnitId)?.name ?? "Unit tidak ditemukan",
        type: row.transactionType, amount: row.amount,
        category: extended.category?.trim() || "Tanpa kategori",
        paymentMethod: extended.paymentMethod?.trim() || "",
        description: row.description?.trim() || "",
        source: row.source === "manual" ? "Manual" : "WhatsApp",
        status: row.status
      };
    })
    .sort((a,b) => a.date.localeCompare(b.date) || a.unitName.localeCompare(b.unitName) || a.id.localeCompare(b.id));

  let income = 0, expense = 0;
  for (const row of transactions) {
    if (row.type === "income") income = safeAdd(income, row.amount);
    else expense = safeAdd(expense, row.amount);
  }
  const net = income - expense;
  if (!Number.isSafeInteger(net)) throw new Error("Selisih laporan melewati batas angka aman.");
  const activeDays = new Set(transactions.map((row) => row.date)).size;
  const daily = groupRows(transactions, (row) => row.date, (row) => row.date);
  const monthly = groupRows(transactions, (row) => row.date.slice(0,7), (row) => row.date.slice(0,7));
  const yearly = groupRows(transactions, (row) => row.date.slice(0,4), (row) => row.date.slice(0,4));
  const categories = groupRows(transactions, (row) => row.category, (row) => row.category)
    .sort((a,b) => b.income - a.income || a.label.localeCompare(b.label));
  const byUnit = new Map<string, ReportBucket>();
  for (const unit of unitsForReport) {
    byUnit.set(unit.id, { key: unit.id, label: unit.name, income: 0, expense: 0, net: 0, count: 0 });
  }
  for (const row of transactions) {
    const bucket = byUnit.get(row.unitId) ?? { key: row.unitId, label: row.unitName, income: 0, expense: 0, net: 0, count: 0 };
    if (row.type === "income") bucket.income = safeAdd(bucket.income, row.amount);
    else bucket.expense = safeAdd(bucket.expense, row.amount);
    bucket.net = bucket.income - bucket.expense;
    if (!Number.isSafeInteger(bucket.net)) throw new Error("Selisih laporan per unit melewati batas angka aman.");
    bucket.count += 1;
    byUnit.set(row.unitId, bucket);
  }
  const unitsReport: UnitReport[] = [...byUnit.values()].map((item) => ({
    ...item, contribution: income > 0 ? item.income / income : 0, unitId: item.key
  })).sort((a,b) => b.income - a.income || a.label.localeCompare(b.label));

  return {
    filters: { ...filters, unitName: filters.unitId ? unitMap.get(filters.unitId)?.name ?? "Unit tidak ditemukan" : undefined }, transactions,
    totals: { income, expense, net, count: transactions.length, activeDays, averageIncomePerActiveDay: activeDays ? income / activeDays : 0 },
    daily, monthly, yearly, units: unitsReport, categories,
    generatedAt: new Date().toISOString()
  };
}
