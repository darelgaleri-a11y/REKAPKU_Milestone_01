import { describe, expect, it } from "vitest";
import { buildLocalInsights } from "./insightBuilder";
import type { AnalysisMetrics } from "./analyticsTypes";

const base: AnalysisMetrics = {
  filters: { startDate: "2026-11-01", endDate: "2026-11-05" },
  comparison: { startDate: "2026-10-27", endDate: "2026-10-31", currentIncome: 150000, previousIncome: 100000, delta: 50000, growthPct: 50, currentExpense: 20000, previousExpense: 10000 },
  totals: { income: 150000, expense: 20000, difference: 130000, transactionCount: 5, activeDays: 5, averageIncomePerActiveDay: 30000 },
  daily: [10000,11000,12000,11000,106000].map((income,i)=>({key:`2026-11-0${i+1}`,label:`2026-11-0${i+1}`,income,expense:0,net:income,count:1})),
  monthly: [], units: [{unitId:"u1",unitName:"Unit A",income:150000,expense:20000,contribution:1,count:5}],
  coverage: {expectedPairs:5,reportedPairs:4,missingPairs:1,holidayPairs:0,closedPairs:0,percentage:80,conflicts:0,pendingReviews:0},
  dataQuality: {score:80,confidence:0.8,notes:[]}, datasetHash:"12345678", generatedAt:"2026-11-30T00:00:00.000Z"
};

describe("local insight builder",()=>{
  it("builds evidence-backed comparison, contribution, anomaly and coverage insights",()=>{
    const result=buildLocalInsights(base);
    expect(result.insights.map(x=>x.type)).toEqual(expect.arrayContaining(["comparison","contribution","anomaly","coverage"]));
    for(const insight of result.insights){expect(insight.evidence).toBeTruthy();expect(insight.recommendation.length).toBeGreaterThan(0);}
  });
  it("does not produce infinite growth when the previous period is zero",()=>{
    const result=buildLocalInsights({...base,comparison:{...base.comparison,previousIncome:0,growthPct:null}});
    expect(result.insights[0].title).toBe("Perbandingan belum tersedia");
    expect(result.insights[0].evidence.growth_pct).toBeNull();
  });
  it("does not infer a zero report count as no business activity cause",()=>{
    const result=buildLocalInsights({...base,totals:{...base.totals,income:0,expense:0,difference:0,transactionCount:0,activeDays:0,averageIncomePerActiveDay:0},daily:[],units:[]});
    expect(result.insights.some(x=>x.type==="recommendation")).toBe(true);
  });
  it("adds a short moving-average comparison when six active-day points exist",()=>{
    const sixDays: AnalysisMetrics = {...base,daily:[...base.daily,{key:"2026-11-06",label:"2026-11-06",income:120000,expense:0,net:120000,count:1}]};
    const result=buildLocalInsights(sixDays);
    expect(result.insights.some(x=>x.type==="trend")).toBe(true);
  });

});
