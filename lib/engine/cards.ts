// Card statements (CC-1, CC-6). No statements table (research.md §3) - which statement a
// charge belongs to, and whether that statement is billed yet, are pure functions of today's
// date and the card's cut-off day, so a statement's displayed charges never drift from
// card_charges (constitution II).

export type Card = { id: string; cutoffDay: number; dueOffsetDays: number };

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
