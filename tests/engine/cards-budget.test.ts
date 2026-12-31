import { describe, expect, it } from "vitest";
import { cardBudgetRemaining } from "@/lib/engine/cards";
import type { ChargeOccurrence } from "@/lib/engine/cards";
import type { BudgetItem } from "@/lib/engine/payroll";

function php(amountMinor: number) {
  return { amountMinor, currency: "PHP" };
}

function occurrence(amountMinor: number): ChargeOccurrence {
  return {
    chargeId: "charge-1",
    cardId: "card-1",
    occurrenceIndex: 0,
    occursOn: "2026-12-20",
    amount: php(amountMinor),
    paySource: "card_budget",
    sourceEnvelopeId: null,
    sourceAccountId: null,
    budgetItemId: "item-1",
  };
}

function budgetItem(amountMinor: number): BudgetItem {
  return {
    id: "item-1",
    amount: php(amountMinor),
    targetKind: "card_bill",
    targetEnvelopeId: null,
    accountId: "acc-1",
  };
}

describe("cardBudgetRemaining (PB-6, CC-5)", () => {
  it("subtracts the occurrences' total from the budget item's amount", () => {
    const result = cardBudgetRemaining(budgetItem(400_000), [occurrence(100_000), occurrence(200_000)], false);
    expect(result.remaining).toEqual(php(100_000));
  });

  it("allows going over budget when the payroll has not been moved yet", () => {
    const result = cardBudgetRemaining(budgetItem(300_000), [occurrence(400_000)], false);
    expect(result.remaining).toEqual(php(-100_000));
    expect(result.overBudgetAllowed).toBe(true);
  });

  it("refuses going over budget once the payroll is moved (in the bank)", () => {
    const result = cardBudgetRemaining(budgetItem(300_000), [occurrence(100_000)], true);
    expect(result.overBudgetAllowed).toBe(false);
  });

  it("still reports overBudgetAllowed false when moved even with room left", () => {
    const result = cardBudgetRemaining(budgetItem(300_000), [occurrence(100_000)], true);
    expect(result.remaining).toEqual(php(200_000));
    expect(result.overBudgetAllowed).toBe(false);
  });
});
