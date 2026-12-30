// Card statements (CC-1, CC-6) and charge occurrence expansion (CC-2, CC-3). No statements
// table (research.md §3) - which statement a charge belongs to, and whether that statement is
// billed yet, are pure functions of today's date and the card's cut-off day, so a statement's
// displayed charges never drift from card_charges (constitution II).

import { subtract, type Money } from "./money";
import type { BudgetItem } from "./payroll";

export type Card = { id: string; cutoffDay: number; dueOffsetDays: number };

export type PaySource = "envelope" | "card_budget" | "outside" | "unallocated";

export type CardChargePlan = {
  id: string;
  cardId: string;
  chargedOn: string;
  // Total amount: for an installment plan, the full price before splitting; for a repeat or
  // one-off charge, the amount charged on every occurrence.
  amount: Money;
  installments: number | null;
  repeatMonthly: boolean;
  paySource: PaySource;
  sourceEnvelopeId: string | null;
  sourceAccountId: string | null;
  budgetItemId: string | null;
};

export type ChargeOccurrence = {
  chargeId: string;
  cardId: string;
  occurrenceIndex: number;
  // This occurrence's own effective charge date, one month on from the last (CC-2, CC-3).
  // Pair with statementFor(card, occursOn) to resolve which statement it lands on.
  occursOn: string;
  amount: Money;
  paySource: PaySource;
  sourceEnvelopeId: string | null;
  sourceAccountId: string | null;
  budgetItemId: string | null;
};

// Adds `months` to a date, clamping the day to the target month's length (same rule as a
// cut-off day, CC-1) rather than overflowing into the month after.
function addMonthsClamped(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const totalMonths = (month - 1) + months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = (((totalMonths % 12) + 12) % 12) + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function splitEvenly(amount: Money, count: number): Money[] {
  const base = Math.trunc(amount.amountMinor / count);
  const remainder = amount.amountMinor - base * count;
  return Array.from({ length: count }, (_, i) => ({
    amountMinor: i === count - 1 ? base + remainder : base,
    currency: amount.currency,
  }));
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// CC-1: a cut-off of 29-31 clamps to the last day of a shorter month.
export function clampCutoff(cutoffDay: number, year: number, month: number): string {
  const day = Math.min(cutoffDay, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// CC-1: a charge belongs to the statement of the card's first cut-off on or after its date.
export function statementFor(card: Card, chargedOn: string): { cutoffOn: string } {
  const [year, month] = chargedOn.split("-").map(Number);
  const thisMonthCutoff = clampCutoff(card.cutoffDay, year, month);
  if (thisMonthCutoff >= chargedOn) {
    return { cutoffOn: thisMonthCutoff };
  }
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return { cutoffOn: clampCutoff(card.cutoffDay, nextYear, nextMonth) };
}

// CC-6: billed strictly after the cut-off date; still building up on the cut-off day itself
// (the last day a charge can still land on it, per statementFor's "on or after" rule) and
// before it.
export function statementStatus(
  card: Card,
  cutoffOn: string,
  today: string,
): "billed" | "building_up" {
  return today > cutoffOn ? "billed" : "building_up";
}

// CC-2, CC-3: one occurrence per installment, or per repeat month through `asOf` plus one
// upcoming occurrence (a monthly repeat has no stored end, so this bounds the expansion to
// what's relevant right now rather than generating indefinitely). `asOf` is extra over
// engine-api.md's documented signature - a repeat_monthly charge has no natural occurrence
// count without it (contracts note exact signatures may be adjusted).
export function expandChargeOccurrences(
  charge: CardChargePlan,
  asOf: string,
): ChargeOccurrence[] {
  const shared = {
    chargeId: charge.id,
    cardId: charge.cardId,
    paySource: charge.paySource,
    sourceEnvelopeId: charge.sourceEnvelopeId,
    sourceAccountId: charge.sourceAccountId,
    budgetItemId: charge.budgetItemId,
  };

  if (charge.installments != null) {
    const amounts = splitEvenly(charge.amount, charge.installments);
    return amounts.map((amount, occurrenceIndex) => ({
      ...shared,
      occurrenceIndex,
      occursOn: addMonthsClamped(charge.chargedOn, occurrenceIndex),
      amount,
    }));
  }

  if (charge.repeatMonthly) {
    const occurrences: ChargeOccurrence[] = [];
    for (let occurrenceIndex = 0; ; occurrenceIndex++) {
      const occursOn = addMonthsClamped(charge.chargedOn, occurrenceIndex);
      occurrences.push({
        ...shared,
        occurrenceIndex,
        occursOn,
        amount: charge.amount,
      });
      if (occursOn > asOf) break;
    }
    return occurrences;
  }

  return [
    {
      ...shared,
      occurrenceIndex: 0,
      occursOn: charge.chargedOn,
      amount: charge.amount,
    },
  ];
}

// PB-6, CC-5: a card_bill budget item's remaining room for its coverage window. Once the
// payroll funding it is moved to actual (in the bank), it cannot be overspent - the charge
// must use an envelope instead; before that, going over just shows a warning.
export function cardBudgetRemaining(
  budgetItem: BudgetItem,
  occurrences: ChargeOccurrence[],
  payrollMoved: boolean,
): { remaining: Money; overBudgetAllowed: boolean } {
  const spent = occurrences.reduce(
    (sum, o) => ({ amountMinor: sum.amountMinor + o.amount.amountMinor, currency: sum.currency }),
    { amountMinor: 0, currency: budgetItem.amount.currency },
  );
  return {
    remaining: subtract(budgetItem.amount, spent),
    overBudgetAllowed: !payrollMoved,
  };
}
