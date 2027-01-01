"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { SECTION_COLORS } from "@/lib/budget-colors";
import { BASE_CURRENCY } from "@/lib/engine/money";
import {
  isPayrollLocked,
  planMoveToActual,
  type BudgetItem,
  type IncomeLine,
} from "@/lib/engine/payroll";
import { isWithinUndoWindow } from "@/lib/engine/undo";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type Result<T> = ({ ok: true } & T) | { ok: false; reason: string };

async function payrollLockReason(
  supabase: SupabaseClient,
  payrollId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("payrolls")
    .select("moved_at")
    .eq("id", payrollId)
    .single();
  if (!data) return "Payroll not found.";
  if (isPayrollLocked({ movedAt: data.moved_at })) {
    return "This payroll is locked - it's already been moved to actual.";
  }
  return null;
}

const upsertBudgetSectionSchema = z.object({
  sectionId: z.string().min(1).optional(),
  payrollId: z.string().min(1),
  name: z.string().trim().min(1, "Enter a section name."),
  color: z.enum(SECTION_COLORS),
});

export type UpsertBudgetSectionInput = z.infer<
  typeof upsertBudgetSectionSchema
>;

// PB-1: sections belong to one payroll and can be renamed; the lock (PB-4, VI) applies to
// budget_items specifically, but a section with no items left to add makes little sense to edit
// on a moved payroll either, so the same check applies here.
export async function upsertBudgetSection(
  input: UpsertBudgetSectionInput,
): Promise<Result<{ sectionId: string }>> {
  const parsed = upsertBudgetSectionSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { sectionId, payrollId, name, color } = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const lockReason = await payrollLockReason(supabase, payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  if (sectionId) {
    const { error } = await supabase
      .from("budget_sections")
      .update({ name, color })
      .eq("id", sectionId);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, sectionId };
  }

  const { data: last } = await supabase
    .from("budget_sections")
    .select("sort")
    .eq("payroll_id", payrollId)
    .order("sort", { ascending: false })
    .limit(1);
  const nextSort = (last?.[0]?.sort ?? -1) + 1;

  const { data, error } = await supabase
    .from("budget_sections")
    .insert({
      household_id: householdId,
      payroll_id: payrollId,
      name,
      color,
      sort: nextSort,
    })
    .select("id")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, sectionId: data.id };
}

const reorderSectionsSchema = z.object({
  payrollId: z.string().min(1),
  sectionIdsInOrder: z.array(z.string().min(1)),
});

export type ReorderSectionsInput = z.infer<typeof reorderSectionsSchema>;

export async function reorderSections(
  input: ReorderSectionsInput,
): Promise<Result<object>> {
  const parsed = reorderSectionsSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();

  for (const [index, sectionId] of parsed.data.sectionIdsInOrder.entries()) {
    const { error } = await supabase
      .from("budget_sections")
      .update({ sort: index })
      .eq("id", sectionId)
      .eq("payroll_id", parsed.data.payrollId);
    if (error) return { ok: false, reason: error.message };
  }
  return { ok: true };
}

const upsertBudgetItemSchema = z
  .object({
    itemId: z.string().min(1).optional(),
    payrollId: z.string().min(1),
    sectionId: z.string().min(1),
    name: z.string().trim().min(1, "Enter a name."),
    amountMinor: z.number().int().min(0, "Amount can't be negative."),
    targetKind: z.enum([
      "envelope",
      "card_bill",
      "spendable",
      "future_spendable",
    ]),
    targetEnvelopeId: z.string().min(1).optional(),
    accountId: z.string().min(1, "Choose an account."),
  })
  .refine(
    (v) =>
      v.targetKind === "card_bill" ? !v.targetEnvelopeId : !!v.targetEnvelopeId,
    {
      message: "Choose an envelope for this item.",
      path: ["targetEnvelopeId"],
    },
  );

export type UpsertBudgetItemInput = z.infer<typeof upsertBudgetItemSchema>;

// PB-1, PB-4, PB-6, VI: card_bill items fund the shared card budget by account only; envelope,
// spendable and future_spendable items need both their target envelope and their own account.
export async function upsertBudgetItem(
  input: UpsertBudgetItemInput,
): Promise<Result<{ itemId: string }>> {
  const parsed = upsertBudgetItemSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const {
    itemId,
    payrollId,
    sectionId,
    name,
    amountMinor,
    targetKind,
    accountId,
  } = parsed.data;
  const targetEnvelopeId =
    targetKind === "card_bill" ? null : (parsed.data.targetEnvelopeId ?? null);

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const lockReason = await payrollLockReason(supabase, payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  if (itemId) {
    const { error } = await supabase
      .from("budget_items")
      .update({
        name,
        amount: amountMinor,
        target_kind: targetKind,
        target_envelope_id: targetEnvelopeId,
        account_id: accountId,
      })
      .eq("id", itemId);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, itemId };
  }

  const { data: last } = await supabase
    .from("budget_items")
    .select("sort")
    .eq("section_id", sectionId)
    .order("sort", { ascending: false })
    .limit(1);
  const nextSort = (last?.[0]?.sort ?? -1) + 1;

  const { data, error } = await supabase
    .from("budget_items")
    .insert({
      household_id: householdId,
      section_id: sectionId,
      name,
      amount: amountMinor,
      target_kind: targetKind,
      target_envelope_id: targetEnvelopeId,
      account_id: accountId,
      sort: nextSort,
    })
    .select("id")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, itemId: data.id };
}

const deleteBudgetItemSchema = z.object({
  itemId: z.string().min(1),
  payrollId: z.string().min(1),
});

export async function deleteBudgetItem(
  input: z.infer<typeof deleteBudgetItemSchema>,
): Promise<Result<object>> {
  const parsed = deleteBudgetItemSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();
  const lockReason = await payrollLockReason(supabase, parsed.data.payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  const { error } = await supabase
    .from("budget_items")
    .delete()
    .eq("id", parsed.data.itemId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

const upsertIncomeLineSchema = z.object({
  incomeId: z.string().min(1).optional(),
  payrollId: z.string().min(1),
  name: z.string().trim().min(1, "Enter a name."),
  amountMinor: z.number().int().min(1, "Enter an amount."),
  accountId: z.string().min(1, "Choose an account."),
});

export type UpsertIncomeLineInput = z.infer<typeof upsertIncomeLineSchema>;

// PB-1: a payroll's income lines, same lock as its budget items (constitution VI) - editing
// income after moving to actual would make the already-recorded leftover and fills wrong.
export async function upsertIncomeLine(
  input: UpsertIncomeLineInput,
): Promise<Result<{ incomeId: string }>> {
  const parsed = upsertIncomeLineSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { incomeId, payrollId, name, amountMinor, accountId } = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const lockReason = await payrollLockReason(supabase, payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  if (incomeId) {
    const { error } = await supabase
      .from("payroll_income")
      .update({ name, amount: amountMinor, account_id: accountId })
      .eq("id", incomeId);
    if (error) return { ok: false, reason: error.message };
    return { ok: true, incomeId };
  }

  const { data, error } = await supabase
    .from("payroll_income")
    .insert({
      household_id: householdId,
      payroll_id: payrollId,
      name,
      amount: amountMinor,
      account_id: accountId,
    })
    .select("id")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, incomeId: data.id };
}

const deleteIncomeLineSchema = z.object({
  incomeId: z.string().min(1),
  payrollId: z.string().min(1),
});

export async function deleteIncomeLine(
  input: z.infer<typeof deleteIncomeLineSchema>,
): Promise<Result<object>> {
  const parsed = deleteIncomeLineSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();
  const lockReason = await payrollLockReason(supabase, parsed.data.payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  const { error } = await supabase
    .from("payroll_income")
    .delete()
    .eq("id", parsed.data.incomeId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

const changePayrollDateSchema = z.object({
  payrollId: z.string().min(1),
  newDate: z.string().trim().min(1, "Enter a date."),
});

export type ChangePayrollDateInput = z.infer<typeof changePayrollDateSchema>;

// PB-5: a payroll's date can move until it's locked - once moved to actual, the date (and the
// card coverage window it drives) is fixed.
export async function changePayrollDate(
  input: ChangePayrollDateInput,
): Promise<Result<object>> {
  const parsed = changePayrollDateSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();
  const lockReason = await payrollLockReason(supabase, parsed.data.payrollId);
  if (lockReason)
    return {
      ok: false,
      reason: "This payroll is already moved to actual - its date is fixed.",
    };

  const { error } = await supabase
    .from("payrolls")
    .update({ pay_date: parsed.data.newDate })
    .eq("id", parsed.data.payrollId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

type TransferRow = {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
  doneAt: string | null;
};

async function loadPayrollBudget(
  supabase: SupabaseClient,
  payrollId: string,
): Promise<{ income: IncomeLine[]; items: BudgetItem[]; payDate: string }> {
  const [{ data: income }, { data: sections }, { data: payroll }] =
    await Promise.all([
      supabase
        .from("payroll_income")
        .select("amount, account_id")
        .eq("payroll_id", payrollId),
      supabase.from("budget_sections").select("id").eq("payroll_id", payrollId),
      supabase.from("payrolls").select("pay_date").eq("id", payrollId).single(),
    ]);

  const sectionIds = (sections ?? []).map((s) => s.id);
  const { data: items } =
    sectionIds.length > 0
      ? await supabase
          .from("budget_items")
          .select("id, amount, target_kind, target_envelope_id, account_id")
          .in("section_id", sectionIds)
      : { data: [] };

  return {
    income: (income ?? []).map((i) => ({
      name: "",
      amount: { amountMinor: i.amount, currency: BASE_CURRENCY },
      accountId: i.account_id,
    })),
    items: (items ?? []).map((i) => ({
      id: i.id,
      amount: { amountMinor: i.amount, currency: BASE_CURRENCY },
      targetKind: i.target_kind,
      targetEnvelopeId: i.target_envelope_id,
      accountId: i.account_id,
    })),
    payDate: payroll!.pay_date,
  };
}

// FS-1: a future_spendable-targeting item's envelope names its own release_offset_days - fetched
// here so planMoveToActual can stamp each such fill's planned release_on (payDate + that many
// days) without needing to know envelope kinds itself.
async function futureSpendableOffsetDays(
  supabase: SupabaseClient,
  envelopeIds: string[],
): Promise<Record<string, number>> {
  if (envelopeIds.length === 0) return {};
  const { data } = await supabase
    .from("envelopes")
    .select("id, release_offset_days")
    .in("id", envelopeIds)
    .eq("kind", "future_spendable");
  const map: Record<string, number> = {};
  for (const row of data ?? []) {
    if (row.release_offset_days !== null) map[row.id] = row.release_offset_days;
  }
  return map;
}

const moveToActualSchema = z.object({
  payrollId: z.string().min(1),
  leftoverEnvelopeId: z.string().min(1),
  leftoverAccountId: z.string().min(1),
});

export type MoveToActualInput = z.infer<typeof moveToActualSchema>;

// T065, CC-4, CC-5: a card_bill item's shared card budget needs its own envelope so a
// paySource = 'card_budget' charge can debit it like any other envelope - one per budget item,
// created the first time its payroll moves to actual (envelopes.budget_item_id, unique).
async function cardBudgetEnvelopeIds(
  supabase: SupabaseClient,
  householdId: string,
  cardBillItems: { id: string }[],
): Promise<Record<string, string>> {
  if (cardBillItems.length === 0) return {};
  const itemIds = cardBillItems.map((i) => i.id);

  const { data: existing } = await supabase
    .from("envelopes")
    .select("id, budget_item_id")
    .in("budget_item_id", itemIds);
  const ids: Record<string, string> = {};
  for (const row of existing ?? []) ids[row.budget_item_id] = row.id;

  const missingIds = itemIds.filter((id) => ids[id] === undefined);
  if (missingIds.length === 0) return ids;

  const { data: names } = await supabase
    .from("budget_items")
    .select("id, name")
    .in("id", missingIds);
  const nameById = new Map((names ?? []).map((n) => [n.id, n.name]));

  const { data: created, error } = await supabase
    .from("envelopes")
    .insert(
      missingIds.map((id) => ({
        household_id: householdId,
        name: `${nameById.get(id) ?? "Card budget"} card budget`,
        kind: "card_budget",
        budget_item_id: id,
      })),
    )
    .select("id, budget_item_id");
  if (error) throw new Error(error.message);
  for (const row of created ?? []) ids[row.budget_item_id] = row.id;
  return ids;
}

// PB-2, PB-3, PB-4, IV: fills every envelope/spendable item (and the leftover) into its own
// account, lists any transfer still needed to get cash there, and locks the payroll's budget
// items. card_bill items draw down their account the same way and now also fund their own
// card_budget envelope (cardBudgetEnvelopeIds above).
export async function moveToActual(
  input: MoveToActualInput,
): Promise<Result<{ transferChecklist: TransferRow[] }>> {
  const parsed = moveToActualSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { payrollId, leftoverEnvelopeId, leftoverAccountId } = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const lockReason = await payrollLockReason(supabase, payrollId);
  if (lockReason) return { ok: false, reason: lockReason };

  const { income, items, payDate } = await loadPayrollBudget(
    supabase,
    payrollId,
  );
  let cardBudgetIds: Record<string, string>;
  try {
    cardBudgetIds = await cardBudgetEnvelopeIds(
      supabase,
      householdId,
      items.filter((i) => i.targetKind === "card_bill"),
    );
  } catch (error) {
    return { ok: false, reason: (error as Error).message };
  }
  const futureSpendableIds = await futureSpendableOffsetDays(
    supabase,
    items
      .filter((i) => i.targetKind === "future_spendable" && i.targetEnvelopeId)
      .map((i) => i.targetEnvelopeId as string),
  );
  const plan = planMoveToActual(
    income,
    items,
    leftoverEnvelopeId,
    leftoverAccountId,
    cardBudgetIds,
    payDate,
    futureSpendableIds,
  );
  const totalIncome = income.reduce((sum, i) => sum + i.amount.amountMinor, 0);
  const totalItems = items.reduce((sum, i) => sum + i.amount.amountMinor, 0);
  if (totalIncome - totalItems < 0) {
    return {
      ok: false,
      reason:
        "You've budgeted more than your income - leftover can't go negative.",
    };
  }

  if (plan.envelopeFills.length > 0) {
    const occurredAt = new Date().toISOString().slice(0, 10);
    const { error } = await supabase.from("transactions").insert(
      plan.envelopeFills.map((fill) => ({
        household_id: householdId,
        occurred_at: occurredAt,
        envelope_id: fill.envelopeId,
        account_id: fill.accountId,
        amount: fill.amount.amountMinor,
        currency: fill.amount.currency,
        kind: "payroll_fill",
        description: "Move to actual",
        link_id: payrollId,
        release_on: fill.releaseOn ?? null,
      })),
    );
    if (error) return { ok: false, reason: error.message };
  }

  let transferChecklist: TransferRow[] = [];
  if (plan.transfers.length > 0) {
    const { data: inserted, error } = await supabase
      .from("transfers")
      .insert(
        plan.transfers.map((t) => ({
          household_id: householdId,
          payroll_id: payrollId,
          from_account_id: t.fromAccountId,
          to_account_id: t.toAccountId,
          amount: t.amount.amountMinor,
        })),
      )
      .select("id, from_account_id, to_account_id, amount, done_at");
    if (error) return { ok: false, reason: error.message };
    transferChecklist = (inserted ?? []).map((t) => ({
      id: t.id,
      fromAccountId: t.from_account_id,
      toAccountId: t.to_account_id,
      amountMinor: t.amount,
      doneAt: t.done_at,
    }));
  }

  const { error: moveError } = await supabase
    .from("payrolls")
    .update({
      moved_at: new Date().toISOString(),
      leftover_envelope_id: leftoverEnvelopeId,
    })
    .eq("id", payrollId);
  if (moveError) return { ok: false, reason: moveError.message };

  return { ok: true, transferChecklist };
}

const tickTransferSchema = z.object({ transferId: z.string().min(1) });

// PB-3: ticking off a transfer just records that the owner moved the real money - idempotent,
// re-ticking an already-done transfer changes nothing worth refusing.
export async function tickTransfer(
  input: z.infer<typeof tickTransferSchema>,
): Promise<Result<object>> {
  const parsed = tickTransferSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();

  const { error } = await supabase
    .from("transfers")
    .update({ done_at: new Date().toISOString() })
    .eq("id", parsed.data.transferId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

const undoMoveToActualSchema = z.object({ payrollId: z.string().min(1) });

// PB-3, PB-4, IV: undo is offered only right within the window right after moving to actual
// (same ~10s window as undoTransaction) - it reverses every envelope fill this created and the
// transfer checklist with it, then unlocks the payroll's items again.
export async function undoMoveToActual(
  input: z.infer<typeof undoMoveToActualSchema>,
): Promise<Result<object>> {
  const parsed = undoMoveToActualSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { payrollId } = parsed.data;
  const supabase = await createClient();

  const { data: payroll, error: fetchError } = await supabase
    .from("payrolls")
    .select("moved_at")
    .eq("id", payrollId)
    .single();
  if (fetchError || !payroll.moved_at) {
    return { ok: false, reason: "This can no longer be undone." };
  }
  if (!isWithinUndoWindow(new Date(payroll.moved_at), new Date())) {
    return { ok: false, reason: "This can no longer be undone." };
  }

  const { error: deleteTransfersError } = await supabase
    .from("transfers")
    .delete()
    .eq("payroll_id", payrollId);
  if (deleteTransfersError) {
    return { ok: false, reason: deleteTransfersError.message };
  }

  const { error: deleteFillsError } = await supabase
    .from("transactions")
    .delete()
    .eq("link_id", payrollId)
    .eq("kind", "payroll_fill");
  if (deleteFillsError) return { ok: false, reason: deleteFillsError.message };

  const { error: unlockError } = await supabase
    .from("payrolls")
    .update({ moved_at: null })
    .eq("id", payrollId);
  if (unlockError) return { ok: false, reason: unlockError.message };

  return { ok: true };
}
