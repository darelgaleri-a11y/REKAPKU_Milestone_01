import { describe, expect, it } from "vitest";
import { getComparisonRange, getDateRangeLength } from "./analyticsRepository";

describe("analytics period comparison", () => {
  it("creates an immediately preceding period with equal length", () => {
    const range = getComparisonRange("2026-11-01", "2026-11-30");
    expect(range).toEqual({ startDate: "2026-10-02", endDate: "2026-10-31" });
    expect(getDateRangeLength(range.startDate, range.endDate)).toBe(30);
  });
  it("handles a one-day range and year boundaries", () => {
    expect(getComparisonRange("2026-01-01", "2026-01-01")).toEqual({ startDate: "2025-12-31", endDate: "2025-12-31" });
  });
});
