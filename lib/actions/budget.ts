"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { SECTION_COLORS } from "@/lib/budget-colors";
import { isPayrollLocked } from "@/lib/engine/payroll";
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
    targetKind: z.enum(["envelope", "card_bill", "spendable"]),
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

// PB-1, PB-4, PB-6, VI: card_bill items fund the shared card budget by account only; envelope
// and spendable items need both their target envelope and their own destination account.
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
