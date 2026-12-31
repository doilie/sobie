// Allocating card charge occurrences to a pay source, and the pay gate (CC-4, CC-7, CC-8, CC-9).
// Pure, no I/O - the server action resolves balances/payroll state from the DB and writes the
// resulting ledger moves (constitution II). All allocated money lands in the household's "For
// CC Payment" envelope at allocation time (CC-7); planMarkPaid only computes how much of that
// envelope a statement's payment draws down - the action resolves which envelope/account rows
// to actually debit.

import type { ChargeOccurrence, PaySource } from "./cards";
import { add, type Money } from "./money";

export type AllocationResult =
  | { ok: true }
  | { ok: false; reason: "insufficient_balance" };

// CC-4, CC-7: envelope/card_budget sources are refused if they can't cover the occurrence;
// outside money has no tracked balance to check.
export function allocate(
  occurrence: ChargeOccurrence,
  source: PaySource,
  sourceBalance: Money,
): AllocationResult {
  if (source === "outside" || source === "unallocated") {
    return { ok: true };
  }
  if (sourceBalance.amountMinor < occurrence.amount.amountMinor) {
    return { ok: false, reason: "insufficient_balance" };
  }
  return { ok: true };
}

export type AllocatedOccurrence = {
  paySource: PaySource;
  // True only for a card_budget-sourced occurrence whose funding payroll hasn't been moved to
  // actual yet - the money isn't in the bank, so paying would draw on funds that aren't there.
  awaitingPayroll: boolean;
};

// CC-8: blocked while anything is unallocated, then while anything still awaits its payroll.
export function canMarkStatementPaid(
  occurrences: AllocatedOccurrence[],
): { ok: true } | { ok: false; reason: "unallocated" | "awaiting_payroll" } {
  if (occurrences.some((o) => o.paySource === "unallocated")) {
    return { ok: false, reason: "unallocated" };
  }
  if (occurrences.some((o) => o.awaitingPayroll)) {
    return { ok: false, reason: "awaiting_payroll" };
  }
  return { ok: true };
}

export type LedgerWriteBatch = {
  cardId: string;
  cutoffOn: string;
  amount: Money;
};

// CC-9: the amount taken from For CC Payment is only ever the allocated total - any occurrence
// that's somehow still unallocated (canMarkStatementPaid should already have blocked this) is
// excluded defensively rather than trusted.
export function planMarkPaid(
  cardId: string,
  cutoffOn: string,
  occurrences: ChargeOccurrence[],
): LedgerWriteBatch {
  const allocated = occurrences.filter((o) => o.paySource !== "unallocated");
  const currency = occurrences[0]?.amount.currency ?? "PHP";
  const amount = allocated.reduce(
    (sum, o) => add(sum, o.amount),
    { amountMinor: 0, currency },
  );
  return { cardId, cutoffOn, amount };
}
