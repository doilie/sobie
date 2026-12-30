import { describe, expect, it } from "vitest";
import { buildSpendingPeriods, currentPeriod } from "@/lib/engine/periods";

describe("buildSpendingPeriods (SP-3)", () => {
  it("builds one period when the next payroll is 15 days away or less", () => {
    const periods = buildSpendingPeriods(
      [{ date: "2026-09-01" }, { date: "2026-09-16" }],
      "2026-09-01",
    );
    expect(periods).toEqual([{ start: "2026-09-01", end: "2026-09-15" }]);
  });

  it("splits at the month boundary when the next payroll is more than 15 days away (spec example)", () => {
    // A Dec 30 payroll with the next on Jan 15 splits into Dec 30-31 and Jan 1-14.
    const periods = buildSpendingPeriods(
      [{ date: "2026-12-30" }, { date: "2027-01-15" }],
      "2026-12-30",
    );
    expect(periods).toEqual([
      { start: "2026-12-30", end: "2026-12-31" },
      { start: "2027-01-01", end: "2027-01-14" },
    ]);
  });

  it("does not split when the gap is exactly 15 days", () => {
    const periods = buildSpendingPeriods(
      [{ date: "2027-01-01" }, { date: "2027-01-16" }],
      "2027-01-01",
    );
    expect(periods).toEqual([{ start: "2027-01-01", end: "2027-01-15" }]);
  });

  it("builds one period per consecutive payroll pair, in order, for more than two payrolls", () => {
    const periods = buildSpendingPeriods(
      [{ date: "2026-09-01" }, { date: "2026-09-16" }, { date: "2026-10-01" }],
      "2026-09-01",
    );
    expect(periods).toEqual([
      { start: "2026-09-01", end: "2026-09-15" },
      { start: "2026-09-16", end: "2026-09-30" },
    ]);
  });

  it("drops periods that ended long before today, keeping ones that haven't", () => {
    // Five payrolls 14 days apart (no 15-day split involved) span 56 days, so the period
    // the first pair builds ends well over 60 days before "today" while the rest don't.
    const toISO = (d: Date) => d.toISOString().slice(0, 10);
    const addDays = (iso: string, days: number) =>
      toISO(
        new Date(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000),
      );

    const payrollDates = [0, 14, 28, 42, 56].map((offset) =>
      addDays("2026-01-01", offset),
    );
    const allPairs = payrollDates.slice(0, -1).map((start, i) => ({
      start,
      end: addDays(payrollDates[i + 1], -1),
    }));
    // Pick "today" so the trim cutoff (today minus the buffer) falls just after the first
    // pair ends but well before the second pair ends - only the first pair should drop.
    const cutoff = addDays(allPairs[0].end, 6);
    const today = addDays(cutoff, 60);

    const periods = buildSpendingPeriods(
      payrollDates.map((date) => ({ date })),
      today,
    );
    expect(periods).toEqual(allPairs.slice(1)); // only the first (oldest) pair is dropped
  });
});

describe("currentPeriod (SP-3)", () => {
  it("returns the period covering today", () => {
    const periods = [
      { start: "2026-12-30", end: "2026-12-31" },
      { start: "2027-01-01", end: "2027-01-14" },
    ];
    expect(currentPeriod(periods, "2027-01-05")).toEqual({
      start: "2027-01-01",
      end: "2027-01-14",
    });
  });

  it("throws when no period covers today", () => {
    const periods = [{ start: "2026-12-30", end: "2026-12-31" }];
    expect(() => currentPeriod(periods, "2027-02-01")).toThrow();
  });
});
