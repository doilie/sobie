import { describe, expect, it } from "vitest";
import { expandChargeOccurrences, type CardChargePlan } from "@/lib/engine/cards";

function basePlan(overrides: Partial<CardChargePlan>): CardChargePlan {
  return {
    id: "charge-1",
    cardId: "card-1",
    chargedOn: "2026-12-01",
    amount: { amountMinor: 1_500_000, currency: "PHP" },
    installments: null,
    repeatMonthly: false,
    paySource: "envelope",
    sourceEnvelopeId: "env-1",
    sourceAccountId: null,
    budgetItemId: null,
    ...overrides,
  };
}

describe("expandChargeOccurrences - installments (CC-2)", () => {
  it("splits the spec's worked example: 15,000 phone in 6 installments", () => {
    const plan = basePlan({ installments: 6 });
    const occurrences = expandChargeOccurrences(plan, "2027-06-01");
    expect(occurrences).toHaveLength(6);
    expect(occurrences.map((o) => o.occurrenceIndex)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(occurrences.map((o) => o.occursOn)).toEqual([
      "2026-12-01",
      "2027-01-01",
      "2027-02-01",
      "2027-03-01",
      "2027-04-01",
      "2027-05-01",
    ]);
    for (const o of occurrences) {
      expect(o.amount).toEqual({ amountMinor: 250_000, currency: "PHP" });
    }
  });

  it("puts any rounding remainder on the last installment", () => {
    const plan = basePlan({ amount: { amountMinor: 1_000, currency: "PHP" }, installments: 3 });
    const occurrences = expandChargeOccurrences(plan, "2027-06-01");
    expect(occurrences.map((o) => o.amount.amountMinor)).toEqual([333, 333, 334]);
    const total = occurrences.reduce((sum, o) => sum + o.amount.amountMinor, 0);
    expect(total).toBe(1_000);
  });

  it("clamps an occurrence's anchor day for a shorter month", () => {
    const plan = basePlan({ chargedOn: "2027-01-31", installments: 3 });
    const occurrences = expandChargeOccurrences(plan, "2027-06-01");
    expect(occurrences.map((o) => o.occursOn)).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
    ]);
  });

  it("carries the charge's pay source and budget item onto every occurrence", () => {
    const plan = basePlan({
      installments: 2,
      paySource: "card_budget",
      sourceEnvelopeId: null,
      budgetItemId: "item-1",
    });
    const occurrences = expandChargeOccurrences(plan, "2027-06-01");
    for (const o of occurrences) {
      expect(o.paySource).toBe("card_budget");
      expect(o.budgetItemId).toBe("item-1");
    }
  });
});

describe("expandChargeOccurrences - one-off charges", () => {
  it("returns a single occurrence for a plain charge", () => {
    const plan = basePlan({});
    const occurrences = expandChargeOccurrences(plan, "2027-06-01");
    expect(occurrences).toHaveLength(1);
    expect(occurrences[0]).toMatchObject({ occurrenceIndex: 0, occursOn: "2026-12-01" });
  });
});

describe("expandChargeOccurrences - monthly repeat (CC-3)", () => {
  it("repeats on the same day each month through asOf, plus one upcoming occurrence", () => {
    const plan = basePlan({ chargedOn: "2026-12-05", repeatMonthly: true });
    const occurrences = expandChargeOccurrences(plan, "2027-02-10");
    expect(occurrences.map((o) => o.occursOn)).toEqual([
      "2026-12-05",
      "2027-01-05",
      "2027-02-05",
      "2027-03-05",
    ]);
  });

  it("charges the full amount every month, not a fraction", () => {
    const plan = basePlan({ chargedOn: "2026-12-05", repeatMonthly: true });
    const occurrences = expandChargeOccurrences(plan, "2027-01-10");
    for (const o of occurrences) {
      expect(o.amount).toEqual({ amountMinor: 1_500_000, currency: "PHP" });
    }
  });
});
