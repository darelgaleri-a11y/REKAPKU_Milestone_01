import { db } from "../../lib/db";
import { getReportData } from "../reports/reportRepository";
import type { AnalysisMetrics, AnalyticsFilters, AnalysisInsight, StoredAnalysisInsight, StoredAnalysisRun, MetricPoint, UnitMetric } from "./analyticsTypes";
import { buildLocalInsights } from "./insightBuilder";
import type { ImportItem } from "../../types/import";

function daysBetween(start: string, end: string): number {
  return Math.floor((new Date(`${end}T00:00:00Z`).getTime() - new Date(`${start}T00:00:00Z`).getTime()) / 86400000) + 1;
}
function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
function previousRange(start: string, end: string) {
  const length = daysBetween(start, end); const previousEnd = shiftDate(start, -1);
  return { startDate: shiftDate(previousEnd, -(length - 1)), endDate: previousEnd };
}
function fnvHash(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) { hash ^= value.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
function pointRows(rows: { key: string; label: string; income: number; expense: number; net: number; count: number }[]): MetricPoint[] { return rows.map((row) => ({ ...row })); }

export async function calculateAnalytics(filters: AnalyticsFilters): Promise<AnalysisMetrics> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(filters.startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(filters.endDate) || filters.endDate < filters.startDate) throw new Error("Periode analisis tidak valid.");
  const comparisonRange = previousRange(filters.startDate, filters.endDate);
  const [current, previous, importItems] = await Promise.all([
    getReportData({ ...filters }), getReportData({ ...comparisonRange, unitId: filters.unitId }), db.importItems.toArray()
  ]);
  const unitRows: UnitMetric[] = current.units.map((unit) => ({ unitId: unit.unitId, unitName: unit.label, income: unit.income, expense: unit.expense, contribution: unit.contribution, count: unit.count }));
  // Count only explicit WhatsApp report markers. Calendar gaps are not assumed to be missing reports.
  const relevant = importItems.filter((item: ImportItem) => item.reportDate && item.reportDate >= filters.startDate && item.reportDate <= filters.endDate && (!filters.unitId || item.unitId === filters.unitId));
  const latestByUnitDate = new Map<string, ImportItem>();
  for (const item of relevant) {
    if (!item.unitId || !item.reportDate) continue;
    const key = `${item.reportDate}|${item.unitId}`; const prior = latestByUnitDate.get(key);
    if (!prior || item.updatedAt > prior.updatedAt) latestByUnitDate.set(key, item);
  }
  const coverageRows = [...latestByUnitDate.values()];
  const reportedPairs = coverageRows.filter((item) => item.reportStatus === "reported").length;
  const missingPairs = coverageRows.filter((item) => item.reportStatus === "missing").length;
  const holidayPairs = coverageRows.filter((item) => item.reportStatus === "holiday").length;
  const closedPairs = coverageRows.filter((item) => item.reportStatus === "closed").length;
  const expectedPairs = reportedPairs + missingPairs + holidayPairs + closedPairs;
  const conflicts = coverageRows.filter((item) => item.conflict || Boolean(item.duplicateOf)).length;
  const pendingReviews = relevant.filter((item) => item.reviewStatus === "pending" || item.reviewStatus === "needs_review").length;
  const coveragePct = expectedPairs ? ((reportedPairs + holidayPairs + closedPairs) / expectedPairs) * 100 : null;
  const notes: string[] = [];
  if (!current.totals.count) notes.push("Belum ada transaksi terkonfirmasi pada periode ini.");
  if (coveragePct === null) notes.push("Kelengkapan belum dapat dihitung karena tidak ada penanda laporan eksplisit.");
  else if (coveragePct < 80) notes.push("Kelengkapan laporan rendah; interpretasi tren perlu kehati-hatian.");
  if (conflicts) notes.push(`${conflicts} pasangan tanggal-unit memiliki kandidat konflik atau duplikat.`);
  if (pendingReviews) notes.push(`${pendingReviews} kandidat impor masih menunggu pemeriksaan.`);
  const coverageFactor = coveragePct === null ? 0.55 : coveragePct / 100;
  const volumeFactor = Math.min(1, current.daily.length / 10);
  const conflictFactor = Math.max(0, 1 - conflicts / Math.max(1, expectedPairs));
  const confidence = Math.max(0.15, Math.min(0.98, 0.45 * coverageFactor + 0.35 * volumeFactor + 0.2 * conflictFactor));
  const canonical = JSON.stringify({ filters, totals: current.totals, daily: current.daily, units: unitRows, comparison: previous.totals, coverageRows: coverageRows.map((r) => [r.reportDate, r.unitId, r.reportStatus, r.amount]) });
  return {
    filters: { ...filters },
    comparison: { startDate: comparisonRange.startDate, endDate: comparisonRange.endDate, currentIncome: current.totals.income, previousIncome: previous.totals.income, delta: current.totals.income - previous.totals.income, growthPct: previous.totals.income > 0 ? ((current.totals.income - previous.totals.income) / previous.totals.income) * 100 : null, currentExpense: current.totals.expense, previousExpense: previous.totals.expense },
    totals: { income: current.totals.income, expense: current.totals.expense, difference: current.totals.net, transactionCount: current.totals.count, activeDays: current.totals.activeDays, averageIncomePerActiveDay: current.totals.averageIncomePerActiveDay },
    daily: pointRows(current.daily), monthly: pointRows(current.monthly), units: unitRows,
    coverage: { expectedPairs, reportedPairs, missingPairs, holidayPairs, closedPairs, percentage: coveragePct, conflicts, pendingReviews },
    dataQuality: { score: Math.round(confidence * 100), confidence, notes },
    datasetHash: fnvHash(canonical), generatedAt: new Date().toISOString()
  };
}
export function getComparisonRange(startDate: string, endDate: string) { return previousRange(startDate, endDate); }
export function getDateRangeLength(startDate: string, endDate: string) { return daysBetween(startDate, endDate); }

/**
 * Insight IDs produced by insightBuilder are intentionally stable labels (for example
 * "comparison-0"). They are not database primary keys. Scope them to the analysis run
 * before storing so rerunning the same period cannot collide with a previous run.
 */
export function makeStoredInsightId(runId: string, insightId: string): string {
  return `${runId}:${insightId}`;
}

function makeId(): string { return globalThis.crypto?.randomUUID?.() ?? `analysis-${Date.now()}-${Math.random().toString(16).slice(2)}`; }
export async function runLocalAnalysis(filters: AnalyticsFilters): Promise<{ run: StoredAnalysisRun; insights: StoredAnalysisInsight[] }> {
  const metrics = await calculateAnalytics(filters);
  const built = buildLocalInsights(metrics);
  const createdAt = new Date().toISOString();
  const run: StoredAnalysisRun = {
    id: makeId(), periodStart: filters.startDate, periodEnd: filters.endDate,
    comparisonStart: metrics.comparison.startDate, comparisonEnd: metrics.comparison.endDate,
    unitId: filters.unitId ?? null, engineType: "local_rules", datasetHash: metrics.datasetHash,
    status: metrics.totals.transactionCount ? "completed" : "insufficient_data",
    metricsSnapshot: metrics, summary: built.summary, createdAt
  };
  // Each analysis run gets its own namespace for insight primary keys. Existing
  // legacy rows with IDs like "comparison-0" remain readable and are not overwritten.
  const insights: StoredAnalysisInsight[] = built.insights.map((insight: AnalysisInsight) => ({
    ...insight,
    id: makeStoredInsightId(run.id, insight.id),
    runId: run.id,
    feedback: null,
    createdAt
  }));
  await db.transaction("rw", db.analysisRuns, db.analysisInsights, async () => {
    await db.analysisRuns.add(run);
    if (insights.length) await db.analysisInsights.bulkAdd(insights);
  });
  return { run, insights };
}
export async function listAnalysisHistory(): Promise<StoredAnalysisRun[]> { return db.analysisRuns.orderBy("createdAt").reverse().limit(10).toArray(); }
export async function listRunInsights(runId: string): Promise<StoredAnalysisInsight[]> { return db.analysisInsights.where("runId").equals(runId).toArray(); }
export async function submitInsightFeedback(insightId: string, feedback: "helpful" | "not_accurate"): Promise<void> {
  const insight = await db.analysisInsights.get(insightId);
  if (!insight) throw new Error("Insight tidak ditemukan.");
  await db.analysisInsights.update(insightId, { feedback });
}
