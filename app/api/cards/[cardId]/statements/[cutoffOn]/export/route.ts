import { NextResponse } from "next/server";
import {
  expandChargeOccurrences,
  statementFor,
  type Card,
  type CardChargePlan,
} from "@/lib/engine/cards";
import { BASE_CURRENCY } from "@/lib/engine/money";
import { csvDocument } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

// CC-10: one row per charge occurrence on this exact statement (paid or not - export is how an
// already-paid statement gets reconciled), oldest first, plus a trailing total row. No header
// row, per spec.md's "the file opens with one row per charge and a total row."
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ cardId: string; cutoffOn: string }> },
) {
  const { cardId, cutoffOn } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  // RLS scopes this to the caller's household, so a card belonging to someone else's household
  // is indistinguishable from a card that doesn't exist - 404, never 403.
  const { data: card } = await supabase
    .from("cards")
    .select("id, name, cutoff_day, due_offset_days")
    .eq("id", cardId)
    .maybeSingle();
  if (!card) return new NextResponse(null, { status: 404 });

  const { data: charges } = await supabase
    .from("card_charges")
    .select(
      "id, charged_on, amount, description, installments, repeat_monthly, pay_source, source_envelope_id, source_account_id, budget_item_id",
    )
    .eq("card_id", cardId);

  const cardForEngine: Card = {
    id: card.id,
    cutoffDay: card.cutoff_day,
    dueOffsetDays: card.due_offset_days,
  };

  const rows: { date: string; description: string; amountMinor: number }[] = [];
  for (const charge of charges ?? []) {
    const plan: CardChargePlan = {
      id: charge.id,
      cardId,
      chargedOn: charge.charged_on,
      amount: { amountMinor: charge.amount, currency: BASE_CURRENCY },
      installments: charge.installments,
      repeatMonthly: charge.repeat_monthly,
      paySource: charge.pay_source,
      sourceEnvelopeId: charge.source_envelope_id,
      sourceAccountId: charge.source_account_id,
      budgetItemId: charge.budget_item_id,
    };
    for (const occurrence of expandChargeOccurrences(plan, cutoffOn)) {
      if (
        statementFor(cardForEngine, occurrence.occursOn).cutoffOn !== cutoffOn
      ) {
        continue;
      }
      rows.push({
        date: occurrence.occursOn,
        description: charge.description,
        amountMinor: occurrence.amount.amountMinor,
      });
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));

  const { data: currencyRow } = await supabase
    .from("currencies")
    .select("decimals")
    .eq("code", BASE_CURRENCY)
    .maybeSingle();
  const decimals = currencyRow?.decimals ?? 2;
  const amountText = (minor: number) =>
    (minor / 10 ** decimals).toFixed(decimals);

  const total = rows.reduce((sum, r) => sum + r.amountMinor, 0);
  const csvRows: (string | number)[][] = rows.map((r) => [
    r.date,
    r.description,
    amountText(r.amountMinor),
  ]);
  csvRows.push(["Total", "", amountText(total)]);

  const filename = `${card.name}-${cutoffOn}.csv`.replace(
    /[^a-zA-Z0-9.-]+/g,
    "_",
  );

  return new NextResponse(csvDocument(csvRows), {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
