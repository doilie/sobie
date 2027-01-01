// Budgeting a payroll (PB-1..PB-6). Pure, no I/O - the server action resolves these inputs from
// the DB and writes planMoveToActual's output as ledger transactions (constitution II, VI).

import { add, subtract, type Money } from "./money";

export type BudgetItem = {
  id: string;
  amount: Money;
  targetKind: "envelope" | "card_bill" | "spendable" | "future_spendable";
  // Both set for envelope/spendable/future_spendable items; only accountId set for card_bill
  // (PB-6's shared pool, no specific envelope).
  targetEnvelopeId: string | null;
  accountId: string;
};

export type IncomeLine = { name: string; amount: Money; accountId: string };

export type EnvelopeFill = {
  envelopeId: string;
  accountId: string;
  amount: Money;
  // FS-1: only set for a fill landing in a future_spendable envelope - the planned release date
  // the forecast (FS-3) looks ahead to, not a trigger for anything (release is manual, FS-2).
  releaseOn?: string;
};

function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
export type Transfer = {
  fromAccountId: string;
  toAccountId: string;
  amount: Money;
};

function sumMoney(amounts: Money[]): Money {
  const currency = amounts[0]?.currency ?? "PHP";
  return amounts.reduce((sum, m) => add(sum, m), { amountMinor: 0, currency });
}

export function leftover(income: Money[], items: BudgetItem[]): Money {
  return subtract(sumMoney(income), sumMoney(items.map((i) => i.amount)));
}

export function isPayrollLocked(payroll: { movedAt?: string | null }): boolean {
  return payroll.movedAt != null;
}

// Card_bill items fund the shared card budget by account (PB-6) rather than a specific envelope.
// cardBudgetEnvelopeIds (budget_item_id -> its card_budget envelope, created by the action
// before calling this) lets a card_bill item get its own fill same as any other item; omitting
// it for a given item (or the whole map, e.g. the budget page's client-side preview, which has
// no envelope ids yet) just leaves that item out of envelopeFills, as before T065.
export function planMoveToActual(
  income: IncomeLine[],
  items: BudgetItem[],
  leftoverEnvelopeId: string,
  leftoverAccountId: string,
  cardBudgetEnvelopeIds: Record<string, string> = {},
  payrollDate?: string,
  futureSpendableOffsetDays: Record<string, number> = {},
): { envelopeFills: EnvelopeFill[]; transfers: Transfer[] } {
  const leftoverAmount = leftover(
    income.map((i) => i.amount),
    items,
  );
  const currency =
    income[0]?.amount.currency ?? items[0]?.amount.currency ?? "PHP";

  const envelopeFills: EnvelopeFill[] = items
    .filter(
      (item): item is BudgetItem & { targetEnvelopeId: string } =>
        item.targetEnvelopeId !== null,
    )
    .map((item) => {
      const offsetDays = futureSpendableOffsetDays[item.targetEnvelopeId];
      return {
        envelopeId: item.targetEnvelopeId,
        accountId: item.accountId,
        amount: item.amount,
        ...(offsetDays !== undefined && payrollDate
          ? { releaseOn: addDaysISO(payrollDate, offsetDays) }
          : {}),
      };
    })
    .concat(
      items
        .filter(
          (item) =>
            item.targetKind === "card_bill" &&
            cardBudgetEnvelopeIds[item.id] !== undefined,
        )
        .map((item) => ({
          envelopeId: cardBudgetEnvelopeIds[item.id],
          accountId: item.accountId,
          amount: item.amount,
        })),
    );
  if (leftoverAmount.amountMinor > 0) {
    envelopeFills.push({
      envelopeId: leftoverEnvelopeId,
      accountId: leftoverAccountId,
      amount: leftoverAmount,
    });
  }

  // Net cash position per account: income lands there (+), items and the leftover draw it down
  // (-). A deficit account needs money transferred in; a surplus account has spare cash to send.
  const net = new Map<string, number>();
  for (const line of income) {
    net.set(
      line.accountId,
      (net.get(line.accountId) ?? 0) + line.amount.amountMinor,
    );
  }
  for (const item of items) {
    net.set(
      item.accountId,
      (net.get(item.accountId) ?? 0) - item.amount.amountMinor,
    );
  }
  if (leftoverAmount.amountMinor > 0) {
    net.set(
      leftoverAccountId,
      (net.get(leftoverAccountId) ?? 0) - leftoverAmount.amountMinor,
    );
  }

  const surpluses: { accountId: string; amountMinor: number }[] = [];
  const deficits: { accountId: string; amountMinor: number }[] = [];
  for (const [accountId, amountMinor] of net) {
    if (amountMinor > 0) surpluses.push({ accountId, amountMinor });
    else if (amountMinor < 0)
      deficits.push({ accountId, amountMinor: -amountMinor });
  }
  surpluses.sort((a, b) => b.amountMinor - a.amountMinor);
  deficits.sort((a, b) => b.amountMinor - a.amountMinor);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < surpluses.length && j < deficits.length) {
    const amountMinor = Math.min(
      surpluses[i].amountMinor,
      deficits[j].amountMinor,
    );
    transfers.push({
      fromAccountId: surpluses[i].accountId,
      toAccountId: deficits[j].accountId,
      amount: { amountMinor, currency },
    });
    surpluses[i].amountMinor -= amountMinor;
    deficits[j].amountMinor -= amountMinor;
    if (surpluses[i].amountMinor === 0) i++;
    if (deficits[j].amountMinor === 0) j++;
  }

  return { envelopeFills, transfers };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampedCutoff(year: number, month: number, cutoffDay: number): string {
  const day = Math.min(cutoffDay, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// PB-6: a payroll's card-budget window runs from the payroll date to each card's first cut-off
// strictly after it, bounded by the day before the next payroll so consecutive windows never
// overlap covering the same card.
export function cardCoverageWindow(
  payrollDate: string,
  nextPayrollDate: string,
  cardCutoffDay: number,
): { from: string; to: string } {
  const [year, month] = payrollDate.split("-").map(Number);
  let cutoff = clampedCutoff(year, month, cardCutoffDay);
  if (cutoff <= payrollDate) {
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    cutoff = clampedCutoff(nextYear, nextMonth, cardCutoffDay);
  }

  const nextPayroll = new Date(`${nextPayrollDate}T00:00:00Z`);
  const dayBeforeNextPayroll = new Date(
    nextPayroll.getTime() - 24 * 60 * 60 * 1000,
  )
    .toISOString()
    .slice(0, 10);

  return {
    from: payrollDate,
    to: cutoff < dayBeforeNextPayroll ? cutoff : dayBeforeNextPayroll,
  };
}
