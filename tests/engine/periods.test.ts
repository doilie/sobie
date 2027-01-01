import { describe, expect, it } from "vitest";
import {
  buildSpendingPeriods,
  currentPeriod,
  isEnvelopePending,
  mood,
  perDayAllowance,
  projectedAllowance,
} from "@/lib/engine/periods";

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

describe("isEnvelopePending (SP-2)", () => {
  it("is not pending when startsOn is unset", () => {
    expect(isEnvelopePending({}, "2026-12-21")).toBe(false);
  });

  it("is pending while startsOn is still in the future (spec example: Dec 21, starts Dec 24)", () => {
    expect(isEnvelopePending({ startsOn: "2026-12-24" }, "2026-12-21")).toBe(
      true,
    );
  });

  it("is no longer pending once startsOn arrives (spec example: Dec 24, starts Dec 24)", () => {
    expect(isEnvelopePending({ startsOn: "2026-12-24" }, "2026-12-24")).toBe(
      false,
    );
  });

  it("is not pending once startsOn is in the past", () => {
    expect(isEnvelopePending({ startsOn: "2026-12-24" }, "2026-12-25")).toBe(
      false,
    );
  });
});

describe("perDayAllowance (SP-1)", () => {
  it("divides spendable cash now by days left in the period (spec example)", () => {
    // Daily ₱1,650 + Dining ₱750 with 3 days left shows ₱800.00/day.
    const period = { start: "2026-09-01", end: "2026-09-10" };
    const result = perDayAllowance(
      [
        { balance: { amountMinor: 165_000, currency: "PHP" }, pending: false },
        { balance: { amountMinor: 75_000, currency: "PHP" }, pending: false },
      ],
      period,
      "2026-09-08", // 3 days left: 8th, 9th, 10th
    );
    expect(result).toEqual({ amountMinor: 80_000, currency: "PHP" });
  });

  it("excludes pending envelopes from the total (SP-2)", () => {
    const period = { start: "2026-09-01", end: "2026-09-10" };
    const result = perDayAllowance(
      [
        { balance: { amountMinor: 100_000, currency: "PHP" }, pending: false },
        { balance: { amountMinor: 900_000, currency: "PHP" }, pending: true },
      ],
      period,
      "2026-09-10", // 1 day left
    );
    expect(result).toEqual({ amountMinor: 100_000, currency: "PHP" });
  });

  it("rounds half up, away from zero", () => {
    const period = { start: "2026-09-01", end: "2026-09-02" };
    const result = perDayAllowance(
      [{ balance: { amountMinor: 5, currency: "PHP" }, pending: false }],
      period,
      "2026-09-01", // 2 days left: 5 / 2 = 2.5 -> 3
    );
    expect(result).toEqual({ amountMinor: 3, currency: "PHP" });
  });
});

describe("mood (SP-7)", () => {
  const threshold = { amountMinor: 50_000, currency: "PHP" };

  it("is worried when the per-day allowance is below the threshold", () => {
    expect(mood({ amountMinor: 49_999, currency: "PHP" }, threshold)).toBe(
      "worried",
    );
  });

  it("is happy when the per-day allowance is at or above the threshold", () => {
    expect(mood({ amountMinor: 50_000, currency: "PHP" }, threshold)).toBe(
      "happy",
    );
    expect(mood({ amountMinor: 50_001, currency: "PHP" }, threshold)).toBe(
      "happy",
    );
  });
});

describe("projectedAllowance (FS-3)", () => {
  const period = { start: "2027-02-01", end: "2027-02-10" }; // 10 days

  it("adds a pending release whose planned date falls within the period", () => {
    const baseline = { amountMinor: 100_000, currency: "PHP" };
    const result = projectedAllowance(
      period,
      baseline,
      [
        {
          releaseOn: "2027-02-05",
          amount: { amountMinor: 50_000, currency: "PHP" },
        },
      ],
      { amountMinor: 0, currency: "PHP" },
    );
    // (100,000 + 50,000) / 10 days = 15,000
    expect(result).toEqual({ amountMinor: 15_000, currency: "PHP" });
  });

  it("ignores a pending release whose planned date falls outside the period", () => {
    const baseline = { amountMinor: 100_000, currency: "PHP" };
    const result = projectedAllowance(
      period,
      baseline,
      [
        {
          releaseOn: "2027-03-01",
          amount: { amountMinor: 50_000, currency: "PHP" },
        },
      ],
      { amountMinor: 0, currency: "PHP" },
    );
    expect(result).toEqual({ amountMinor: 10_000, currency: "PHP" });
  });

  it("nets out amounts already earmarked in that period's own not-yet-moved budget", () => {
    const baseline = { amountMinor: 100_000, currency: "PHP" };
    const result = projectedAllowance(
      period,
      baseline,
      [
        {
          releaseOn: "2027-02-05",
          amount: { amountMinor: 50_000, currency: "PHP" },
        },
      ],
      { amountMinor: 30_000, currency: "PHP" },
    );
    // (100,000 + 50,000 - 30,000) / 10 days = 12,000
    expect(result).toEqual({ amountMinor: 12_000, currency: "PHP" });
  });

  it("includes a release landing exactly on the period's start or end date", () => {
    const baseline = { amountMinor: 0, currency: "PHP" };
    const result = projectedAllowance(
      period,
      baseline,
      [
        {
          releaseOn: "2027-02-01",
          amount: { amountMinor: 10_000, currency: "PHP" },
        },
        {
          releaseOn: "2027-02-10",
          amount: { amountMinor: 10_000, currency: "PHP" },
        },
      ],
      { amountMinor: 0, currency: "PHP" },
    );
    expect(result).toEqual({ amountMinor: 2_000, currency: "PHP" });
  });
});
