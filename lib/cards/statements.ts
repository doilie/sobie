// CC-1..CC-9: grouping card_charges' expanded occurrences into statements and resolving each
// occurrence's effective pay source - shared by the Cards page's display and markStatementPaid's
// gate/total, so the two can't drift apart on what "allocated" means.

import {
  expandChargeOccurrences,
  statementFor,
  type CardChargePlan,
  type ChargeOccurrence,
  type PaySource,
} from "@/lib/engine/cards";
import { BASE_CURRENCY } from "@/lib/engine/money";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CardMeta = {
  id: string;
  name: string;
  cutoffDay: number;
  dueOffsetDays: number;
};

export type EffectiveSource = {
  paySource: PaySource;
  budgetItemId: string | null;
};

export type StatementOccurrence = {
  occurrence: ChargeOccurrence;
  chargeId: string;
  source: EffectiveSource;
};

export type StatementGroup = {
  cardId: string;
  cutoffOn: string;
  occurrences: StatementOccurrence[];
};

// A card_bill budget item (PB-6) and whether the payroll funding it is moved to actual (CC-5).
export async function loadCardBudgetPayrollMap(
  supabase: SupabaseClient,
): Promise<Map<string, { payrollId: string; moved: boolean }>> {
  const { data: budgetItems } = await supabase
    .from("budget_items")
    .select("id, section_id")
    .eq("target_kind", "card_bill");
  const sectionIds = [...new Set((budgetItems ?? []).map((i) => i.section_id))];
  const { data: sections } =
    sectionIds.length > 0
      ? await supabase
          .from("budget_sections")
          .select("id, payroll_id")
          .in("id", sectionIds)
      : { data: [] };
  const payrollIdBySectionId = new Map(
    (sections ?? []).map((s) => [s.id, s.payroll_id]),
  );
  const payrollIds = [...new Set((sections ?? []).map((s) => s.payroll_id))];
  const { data: payrolls } =
    payrollIds.length > 0
      ? await supabase
          .from("payrolls")
          .select("id, moved_at")
          .in("id", payrollIds)
      : { data: [] };
  const movedByPayrollId = new Map(
    (payrolls ?? []).map((p) => [p.id, p.moved_at != null]),
  );

  const result = new Map<string, { payrollId: string; moved: boolean }>();
  for (const item of budgetItems ?? []) {
    const payrollId = payrollIdBySectionId.get(item.section_id);
    if (payrollId) {
      result.set(item.id, {
        payrollId,
        moved: movedByPayrollId.get(payrollId) ?? false,
      });
    }
  }
  return result;
}

// Every unpaid statement, keyed "cardId|cutoffOn" (CC-1, CC-6). An occurrence's effective source
// is charge_allocations' row for it if one exists (allocateCharge always writes one, even for
// occurrence 0, so a re-allocation always wins); otherwise the charge's own pay_source for
// occurrence 0 (addCardCharge only settles that one directly), or unallocated for any other.
export async function loadStatementGroups(supabase: SupabaseClient): Promise<{
  groups: Map<string, StatementGroup>;
  cardsById: Map<string, CardMeta>;
}> {
  const asOf = new Date().toISOString().slice(0, 10);

  const [
    { data: cards },
    { data: charges },
    { data: allocations },
    { data: payments },
  ] = await Promise.all([
    supabase.from("cards").select("id, name, cutoff_day, due_offset_days"),
    supabase
      .from("card_charges")
      .select(
        "id, card_id, charged_on, amount, pay_source, source_envelope_id, source_account_id, budget_item_id, installments, repeat_monthly",
      ),
    supabase
      .from("charge_allocations")
      .select(
        "charge_id, occurrence_index, pay_source, source_envelope_id, source_account_id, budget_item_id",
      ),
    supabase.from("statement_payments").select("card_id, cutoff_on"),
  ]);

  const cardsById = new Map(
    (cards ?? []).map((c) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        cutoffDay: c.cutoff_day,
        dueOffsetDays: c.due_offset_days,
      },
    ]),
  );
  const allocationByChargeAndIndex = new Map(
    (allocations ?? []).map((a) => [`${a.charge_id}:${a.occurrence_index}`, a]),
  );
  const paidStatements = new Set(
    (payments ?? []).map((p) => `${p.card_id}|${p.cutoff_on}`),
  );

  const groups = new Map<string, StatementGroup>();
  for (const charge of charges ?? []) {
    const card = cardsById.get(charge.card_id);
    if (!card) continue;
    const plan: CardChargePlan = {
      id: charge.id,
      cardId: charge.card_id,
      chargedOn: charge.charged_on,
      amount: { amountMinor: charge.amount, currency: BASE_CURRENCY },
      installments: charge.installments,
      repeatMonthly: charge.repeat_monthly,
      paySource: charge.pay_source,
      sourceEnvelopeId: charge.source_envelope_id,
      sourceAccountId: charge.source_account_id,
      budgetItemId: charge.budget_item_id,
    };

    for (const occurrence of expandChargeOccurrences(plan, asOf)) {
      const allocation = allocationByChargeAndIndex.get(
        `${charge.id}:${occurrence.occurrenceIndex}`,
      );
      const source: EffectiveSource = allocation
        ? {
            paySource: allocation.pay_source,
            budgetItemId: allocation.budget_item_id,
          }
        : occurrence.occurrenceIndex === 0
          ? {
              paySource: charge.pay_source,
              budgetItemId: charge.budget_item_id,
            }
          : { paySource: "unallocated", budgetItemId: null };

      const { cutoffOn } = statementFor(card, occurrence.occursOn);
      const key = `${card.id}|${cutoffOn}`;
      if (paidStatements.has(key)) continue;
      const group: StatementGroup = groups.get(key) ?? {
        cardId: card.id,
        cutoffOn,
        occurrences: [],
      };
      group.occurrences.push({ occurrence, chargeId: charge.id, source });
      groups.set(key, group);
    }
  }
  return { groups, cardsById };
}

export type Category =
  "envelope_outside" | "card_budget_ready" | "card_budget_future" | "none";

export function categorize(
  source: EffectiveSource,
  movedByBudgetItemId: Map<string, { moved: boolean }>,
): Category {
  if (source.paySource === "unallocated") return "none";
  if (source.paySource === "card_budget") {
    return movedByBudgetItemId.get(source.budgetItemId ?? "")?.moved
      ? "card_budget_ready"
      : "card_budget_future";
  }
  return "envelope_outside";
}
