import { BASE_CURRENCY, roundHalfUp, type Money } from "@/lib/engine/money";

export type SpendingPeriod = { start: string; end: string };

// Periods older than this (relative to "today") are dropped so the list doesn't grow forever.
// Not rule-driven - callers always enter the next payday before the current one runs out, so
// the only job this does is trim ancient history.
const TRIM_BUFFER_DAYS = 60;

function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

function endOfMonthUTC(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
}

function startOfNextMonthUTC(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
}

// SP-3: periods run from one payroll date to the next. A gap of more than 15 days splits into
// payroll-date-to-month-end, then month-start-to-next-payroll, with the leftover at the split
// carried over (the carry itself is rollover.ts's job, not this function's).
export function buildSpendingPeriods(
  payrolls: { date: string }[],
  today: string,
): SpendingPeriod[] {
  const sorted = [...new Set(payrolls.map((p) => p.date))].sort();
  const periods: SpendingPeriod[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const current = parseISODate(sorted[i]);
    const next = parseISODate(sorted[i + 1]);
    const dayBeforeNext = toISODate(addDays(next, -1));

    if (daysBetween(current, next) > 15) {
      periods.push({
        start: sorted[i],
        end: toISODate(endOfMonthUTC(current)),
      });
      periods.push({
        start: toISODate(startOfNextMonthUTC(current)),
        end: dayBeforeNext,
      });
    } else {
      periods.push({ start: sorted[i], end: dayBeforeNext });
    }
  }

  const cutoff = toISODate(addDays(parseISODate(today), -TRIM_BUFFER_DAYS));
  return periods.filter((p) => p.end >= cutoff);
}

export function currentPeriod(
  periods: SpendingPeriod[],
  today: string,
): SpendingPeriod {
  const match = periods.find((p) => p.start <= today && today <= p.end);
  if (!match) throw new Error(`No spending period covers ${today}`);
  return match;
}

// SP-2: an envelope with a future starts_on is pending until that date arrives; from that day
// on (inclusive) it's active. No starts_on at all means it's never pending.
export function isEnvelopePending(
  envelope: { startsOn?: string },
  today: string,
): boolean {
  return envelope.startsOn !== undefined && envelope.startsOn > today;
}

// SP-1: spendable per day = spendable cash now (every non-pending spendable envelope's balance,
// SP-2) divided by days left in the current period, inclusive of today.
export function perDayAllowance(
  spendableEnvelopes: { balance: Money; pending: boolean }[],
  period: SpendingPeriod,
  today: string,
): Money {
  const counted = spendableEnvelopes.filter((e) => !e.pending);
  const currency = counted[0]?.balance.currency ?? BASE_CURRENCY;
  const totalMinor = counted.reduce((sum, e) => sum + e.balance.amountMinor, 0);
  const daysLeft =
    daysBetween(parseISODate(today), parseISODate(period.end)) + 1;
  return { amountMinor: roundHalfUp(totalMinor / daysLeft), currency };
}

// FS-3: a future period's projected daily rate adds any Future Spendable money planned to
// release within it, net of amounts already earmarked in that period's own not-yet-moved payroll
// budget - no "days left" discount the way perDayAllowance has, since the whole period is still
// ahead of today.
export function projectedAllowance(
  period: SpendingPeriod,
  baselineTotal: Money,
  pendingReleases: { releaseOn: string; amount: Money }[],
  notYetMovedBudget: Money,
): Money {
  const releasesInPeriodMinor = pendingReleases
    .filter((r) => r.releaseOn >= period.start && r.releaseOn <= period.end)
    .reduce((sum, r) => sum + r.amount.amountMinor, 0);
  const totalMinor =
    baselineTotal.amountMinor +
    releasesInPeriodMinor -
    notYetMovedBudget.amountMinor;
  const days =
    daysBetween(parseISODate(period.start), parseISODate(period.end)) + 1;
  return {
    amountMinor: roundHalfUp(totalMinor / days),
    currency: baselineTotal.currency,
  };
}

// SP-7: the mood follows the per-day allowance against the low threshold - strictly below is
// worried, at or above is happy.
export function mood(perDay: Money, threshold: Money): "happy" | "worried" {
  return perDay.amountMinor < threshold.amountMinor ? "worried" : "happy";
}
