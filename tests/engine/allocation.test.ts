import { describe, expect, it } from "vitest";
import {
  allocate,
  canMarkStatementPaid,
  planMarkPaid,
  type AllocatedOccurrence,
} from "@/lib/engine/allocation";
import type { ChargeOccurrence } from "@/lib/engine/cards";

function php(amountMinor: number) {
  return { amountMinor, currency: "PHP" };
}

function occurrence(overrides: Partial<ChargeOccurrence> = {}): ChargeOccurrence {
  return {
    chargeId: "charge-1",
    cardId: "card-1",
    occurrenceIndex: 0,
    occursOn: "2026-12-20",
    amount: php(99_900),
    paySource: "unallocated",
    sourceEnvelopeId: null,
    sourceAccountId: null,
    budgetItemId: null,
    ...overrides,
  };
}

describe("allocate (CC-4, CC-7)", () => {
  it("refuses when the source balance is less than the occurrence amount", () => {
    const result = allocate(occurrence({ amount: php(99_900) }), "envelope", php(50_000));
    expect(result).toEqual({ ok: false, reason: "insufficient_balance" });
  });

  it("allows when the source balance covers the occurrence amount", () => {
    const result = allocate(occurrence({ amount: php(99_900) }), "envelope", php(99_900));
    expect(result).toEqual({ ok: true });
  });

  it("allows card_budget the same way as envelope", () => {
    const result = allocate(occurrence({ amount: php(50_000) }), "card_budget", php(50_000));
    expect(result).toEqual({ ok: true });
  });

  it("never checks balance for outside money", () => {
    const result = allocate(occurrence({ amount: php(999_999_999) }), "outside", php(0));
    expect(result).toEqual({ ok: true });
  });
});

describe("canMarkStatementPaid (CC-8)", () => {
  function allocated(paySource: AllocatedOccurrence["paySource"], awaitingPayroll = false): AllocatedOccurrence {
    return { paySource, awaitingPayroll };
  }

  it("refuses while any occurrence is unallocated", () => {
    const result = canMarkStatementPaid([allocated("envelope"), allocated("unallocated")]);
    expect(result).toEqual({ ok: false, reason: "unallocated" });
  });

  it("refuses while any allocated occurrence awaits its payroll", () => {
    const result = canMarkStatementPaid([
      allocated("envelope"),
      allocated("card_budget", true),
    ]);
    expect(result).toEqual({ ok: false, reason: "awaiting_payroll" });
  });

  it("checks unallocated before awaiting_payroll", () => {
    const result = canMarkStatementPaid([
      allocated("unallocated"),
      allocated("card_budget", true),
    ]);
    expect(result).toEqual({ ok: false, reason: "unallocated" });
  });

  it("allows when every occurrence is allocated and nothing awaits a payroll", () => {
    const result = canMarkStatementPaid([allocated("envelope"), allocated("outside")]);
    expect(result).toEqual({ ok: true });
  });

  it("allows an empty statement", () => {
    expect(canMarkStatementPaid([])).toEqual({ ok: true });
  });
});

describe("planMarkPaid (CC-9)", () => {
  it("totals only the allocated occurrences", () => {
    const batch = planMarkPaid("card-1", "2026-12-18", [
      occurrence({ paySource: "envelope", amount: php(50_000) }),
      occurrence({ paySource: "card_budget", amount: php(30_000) }),
      occurrence({ paySource: "unallocated", amount: php(999_999) }),
    ]);
    expect(batch).toEqual({
      cardId: "card-1",
      cutoffOn: "2026-12-18",
      amount: php(80_000),
    });
  });

  it("totals zero for a statement with nothing allocated", () => {
    const batch = planMarkPaid("card-1", "2026-12-18", [
      occurrence({ paySource: "unallocated", amount: php(999_999) }),
    ]);
    expect(batch.amount).toEqual(php(0));
  });
});
