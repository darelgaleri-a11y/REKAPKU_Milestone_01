export type AnalyticsFilters = { startDate: string; endDate: string; unitId?: string };
export type MetricPoint = { key: string; label: string; income: number; expense: number; net: number; count: number };
export type UnitMetric = { unitId: string; unitName: string; income: number; expense: number; contribution: number; count: number };
export type CoverageMetric = { expectedPairs: number; reportedPairs: number; missingPairs: number; holidayPairs: number; closedPairs: number; percentage: number | null; conflicts: number; pendingReviews: number };
export type AnalysisMetrics = {
  filters: AnalyticsFilters;
  comparison: { startDate: string; endDate: string; currentIncome: number; previousIncome: number; delta: number; growthPct: number | null; currentExpense: number; previousExpense: number };
  totals: { income: number; expense: number; difference: number; transactionCount: number; activeDays: number; averageIncomePerActiveDay: number };
  daily: MetricPoint[]; monthly: MetricPoint[]; units: UnitMetric[]; coverage: CoverageMetric;
  dataQuality: { score: number; confidence: number; notes: string[] }; datasetHash: string; generatedAt: string;
};
export type AnalysisInsight = {
  id: string; type: "comparison" | "trend" | "contribution" | "anomaly" | "coverage" | "recommendation";
  title: string; summary: string; severity: "info" | "watch" | "important"; confidence: number;
  evidence: Record<string, string | number | null>; recommendation: string; limitations: string;
};
export type AnalysisRun = {
  id: string; periodStart: string; periodEnd: string; comparisonStart: string; comparisonEnd: string;
  unitId: string | null; engineType: "local_rules" | "cloud_llm"; modelName?: string; promptVersion?: string; cloudRunId?: string; datasetHash: string; status: "completed" | "insufficient_data";
  metricsSnapshot: AnalysisMetrics; summary: string; createdAt: string;
};

export type StoredAnalysisRun = AnalysisRun & { cloudSummary?: string; feedback?: "helpful" | "not_accurate" | null };
export type StoredAnalysisInsight = AnalysisInsight & { runId: string; origin?: "local" | "cloud"; cloudInsightId?: string; feedback?: "helpful" | "not_accurate" | null; createdAt: string };
