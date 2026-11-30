import { describe, expect, it } from "vitest";
import { minimizeMetrics } from "./supabaseCloud";
import type { AnalysisMetrics } from "../features/ai-analysis/analyticsTypes";

const metrics: AnalysisMetrics = {
  filters: { startDate: "2026-11-01", endDate: "2026-11-30", unitId: "private-unit-id" },
  comparison: { startDate: "2026-10-02", endDate: "2026-10-31", currentIncome: 100000, previousIncome: 90000, delta: 10000, growthPct: 11.1, currentExpense: 10000, previousExpense: 8000 },
  totals: { income: 100000, expense: 10000, difference: 90000, transactionCount: 4, activeDays: 3, averageIncomePerActiveDay: 33333.3 },
  daily: [{ key: "2026-11-01", label: "2026-11-01", income: 100000, expense: 10000, net: 90000, count: 4 }],
  monthly: [],
  units: [{ unitId: "secret-id", unitName: "Nama Unit Rahasia", income: 100000, expense: 10000, contribution: 1, count: 4 }],
  coverage: { expectedPairs: 1, reportedPairs: 1, missingPairs: 0, holidayPairs: 0, closedPairs: 0, percentage: 100, conflicts: 0, pendingReviews: 0 },
  dataQuality: { score: 95, confidence: 0.95, notes: ["private note must not be sent"] },
  datasetHash: "a1b2c3d4", generatedAt: "2026-11-30T00:00:00.000Z"
};

describe("Cloud AI data minimizer", () => {
  it("replaces unit identifiers and names with neutral labels", () => {
    const payload = minimizeMetrics(metrics);
    expect(payload.units[0].label).toBe("Unit 1");
    expect(JSON.stringify(payload)).not.toContain("Nama Unit Rahasia");
    expect(JSON.stringify(payload)).not.toContain("secret-id");
    expect(payload.filters.unit_filter).toBe("selected");
  });
  it("does not include free-text notes or WhatsApp source content", () => {
    const payload = minimizeMetrics(metrics);
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("private note");
    expect(serialized).not.toContain("whatsapp");
    expect(serialized).not.toContain("sender");
  });
  it("contains aggregate-only fields", () => {
    const payload = minimizeMetrics(metrics);
    expect(payload).toHaveProperty("totals");
    expect(payload).toHaveProperty("daily");
    expect(payload).not.toHaveProperty("transactions");
    expect(payload).not.toHaveProperty("raw_chat");
  });
});
