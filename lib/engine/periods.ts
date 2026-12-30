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
