"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { BASE_CURRENCY } from "@/lib/engine/money";
import {
  cardBudgetRemaining,
  expandChargeOccurrences,
  statementFor,
  type Card,
  type CardChargePlan,
  type ChargeOccurrence,
} from "@/lib/engine/cards";
import {
  canMarkStatementPaid,
  planMarkPaid,
  type AllocatedOccurrence,
} from "@/lib/engine/allocation";
import { isWithinUndoWindow } from "@/lib/engine/undo";
import {
  loadCardBudgetPayrollMap,
  loadStatementGroups,
} from "@/lib/cards/statements";
import type { BudgetItem } from "@/lib/engine/payroll";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type Result<T> = ({ ok: true } & T) | { ok: false; reason: string };

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const createCardSchema = z.object({
  bankId: z.string().uuid(),
  name: z.string().trim().min(1, "Enter a card name.").max(60),
  // data-model.md `cards.cutoff_day`/`cards.due_offset_days` (CC-1): cutoff_day is 1-31
  // (29-31 clamp to month end at read time, lib/engine/cards.ts), due_offset_days >= 0.
  cutoffDay: z.number().int().min(1).max(31),
  dueOffsetDays: z.number().int().min(0),
});

export type CreateCardInput = z.infer<typeof createCardSchema>;

export async function createCard(
  input: CreateCardInput,
): Promise<Result<{ card: { id: string; name: string } }>> {
  const parsed = createCardSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { bankId, name, cutoffDay, dueOffsetDays } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data, error } = await supabase
    .from("cards")
    .insert({
      household_id: householdId,
      bank_id: bankId,
      name,
      cutoff_day: cutoffDay,
      due_offset_days: dueOffsetDays,
    })
    .select("id, name")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, card: data };
}

async function envelopeAccountBalance(
  supabase: SupabaseClient,
  envelopeId: string,
  accountId: string,
): Promise<number> {
  const { data } = await supabase
    .from("transactions")
    .select("amount")
    .eq("envelope_id", envelopeId)
    .eq("account_id", accountId);
  return (data ?? []).reduce((sum, t) => sum + t.amount, 0);
}

async function ccPaymentEnvelopeId(
  supabase: SupabaseClient,
): Promise<string | null> {
  const { data } = await supabase
    .from("envelopes")
    .select("id")
    .eq("kind", "cc_payment")
    .maybeSingle();
  return data?.id ?? null;
}

// Every occurrence currently attributed to a card_budget budget item, across every unpaid
// statement (a paid one already drew its money out, so it no longer counts against the budget's
// remaining room) - used to check CC-5's over-budget rule for both a brand new charge
// (addCardCharge) and a re-allocation (allocateCharge), which may move an occurrence onto or off
// of this budget item.
async function cardBudgetUsage(
  supabase: SupabaseClient,
  budgetItemId: string,
  exclude?: { chargeId: string; occurrenceIndex: number },
): Promise<ChargeOccurrence[]> {
  const { groups } = await loadStatementGroups(supabase);
  const occurrences: ChargeOccurrence[] = [];
  for (const group of groups.values()) {
    for (const { occurrence, chargeId, source } of group.occurrences) {
      if (source.paySource !== "card_budget") continue;
      if (source.budgetItemId !== budgetItemId) continue;
      if (
        exclude &&
        chargeId === exclude.chargeId &&
        occurrence.occurrenceIndex === exclude.occurrenceIndex
      ) {
        continue;
      }
      occurrences.push(occurrence);
    }
  }
  return occurrences;
}

type ResolvedSource = {
  ccpEnvelopeId: string | null;
  cardBudgetEnvelopeId: string | null;
  cardBudgetAccountId: string | null;
  cardBudgetMoved: boolean;
};

// CC-4, CC-5, CC-7: checks whether a pay source can actually cover an occurrence - an envelope's
// own balance (per account, same as a budget item), a card_budget's remaining room once its
// payroll is in the bank, or nothing at all for outside money or leaving it unallocated. Read-only
// - callers write the ledger themselves via writeSourceLedger once this says ok, so a rejected
// (re-)allocation never has to be rolled back.
async function resolveSource(
  supabase: SupabaseClient,
  params: {
    amountMinor: number;
    paySource: "envelope" | "card_budget" | "outside" | "unallocated";
    sourceEnvelopeId?: string | null;
    sourceAccountId?: string | null;
    budgetItemId?: string | null;
    excludeOccurrence?: { chargeId: string; occurrenceIndex: number };
  },
): Promise<Result<ResolvedSource>> {
  if (params.paySource === "unallocated") {
    return {
      ok: true,
      ccpEnvelopeId: null,
      cardBudgetEnvelopeId: null,
      cardBudgetAccountId: null,
      cardBudgetMoved: false,
    };
  }

  if (params.paySource === "envelope") {
    const balance = await envelopeAccountBalance(
      supabase,
      params.sourceEnvelopeId!,
      params.sourceAccountId!,
    );
    if (balance < params.amountMinor) {
      return { ok: false, reason: "Not enough in that envelope there." };
    }
  }

  let cardBudgetMoved = false;
  let cardBudgetEnvelopeId: string | null = null;
  let cardBudgetAccountId: string | null = null;
  if (params.paySource === "card_budget") {
    const { data: budgetItem } = await supabase
      .from("budget_items")
      .select("id, amount, account_id, section_id")
      .eq("id", params.budgetItemId!)
      .single();
    if (!budgetItem) return { ok: false, reason: "Budget item not found." };
    cardBudgetAccountId = budgetItem.account_id;

    const { data: section } = await supabase
      .from("budget_sections")
      .select("payroll_id")
      .eq("id", budgetItem.section_id)
      .single();
    const { data: payroll } = await supabase
      .from("payrolls")
      .select("moved_at")
      .eq("id", section!.payroll_id)
      .single();
    cardBudgetMoved = payroll?.moved_at != null;

    const existingOccurrences = await cardBudgetUsage(
      supabase,
      params.budgetItemId!,
      params.excludeOccurrence,
    );
    const thisOccurrence: ChargeOccurrence = {
      chargeId: "pending",
      cardId: "pending",
      occurrenceIndex: 0,
      occursOn: today(),
      amount: { amountMinor: params.amountMinor, currency: BASE_CURRENCY },
      paySource: "card_budget",
      sourceEnvelopeId: null,
      sourceAccountId: null,
      budgetItemId: params.budgetItemId!,
    };
    const budgetItemForEngine: BudgetItem = {
      id: budgetItem.id,
      amount: { amountMinor: budgetItem.amount, currency: BASE_CURRENCY },
      targetKind: "card_bill",
      targetEnvelopeId: null,
      accountId: budgetItem.account_id,
    };
    const { remaining } = cardBudgetRemaining(
      budgetItemForEngine,
      [...existingOccurrences, thisOccurrence],
      cardBudgetMoved,
    );
    if (cardBudgetMoved && remaining.amountMinor < 0) {
      return {
        ok: false,
        reason:
          "This card budget is already in the bank and doesn't have enough left. Pay with an envelope instead.",
      };
    }

    if (cardBudgetMoved) {
      const { data: envelope } = await supabase
        .from("envelopes")
        .select("id")
        .eq("budget_item_id", params.budgetItemId!)
        .maybeSingle();
      if (!envelope) {
        return { ok: false, reason: "This card budget isn't funded yet." };
      }
      cardBudgetEnvelopeId = envelope.id;
    }
  }

  let ccpEnvelopeId: string | null = null;
  if (
    params.paySource === "envelope" ||
    params.paySource === "outside" ||
    cardBudgetMoved
  ) {
    ccpEnvelopeId = await ccPaymentEnvelopeId(supabase);
    if (!ccpEnvelopeId) {
      return {
        ok: false,
        reason: "Create a For CC Payment envelope first, in Setup.",
      };
    }
  }

  return {
    ok: true,
    ccpEnvelopeId,
    cardBudgetEnvelopeId,
    cardBudgetAccountId,
    cardBudgetMoved,
  };
}

// Writes the ledger moves for an already-checked source (resolveSource must have returned ok
// first). Every allocated source lands its money in For CC Payment (CC-7) under the same
// link_id, so undoing or re-allocating the occurrence later can find and remove exactly this
// pair.
async function writeSourceLedger(
  supabase: SupabaseClient,
  params: {
    householdId: string;
    chargedOn: string;
    description: string;
    categoryId?: string | null;
    amountMinor: number;
    paySource: "envelope" | "card_budget" | "outside" | "unallocated";
    sourceEnvelopeId?: string | null;
    sourceAccountId?: string | null;
    linkId: string;
    resolved: ResolvedSource;
  },
): Promise<Result<object>> {
  if (params.paySource === "unallocated") return { ok: true };

  if (params.paySource === "envelope") {
    const { error } = await supabase.from("transactions").insert([
      {
        household_id: params.householdId,
        occurred_at: params.chargedOn,
        envelope_id: params.sourceEnvelopeId,
        account_id: params.sourceAccountId,
        amount: -params.amountMinor,
        currency: BASE_CURRENCY,
        kind: "card_charge",
        description: params.description,
        category_id: params.categoryId ?? null,
        link_id: params.linkId,
      },
      {
        household_id: params.householdId,
        occurred_at: params.chargedOn,
        envelope_id: params.resolved.ccpEnvelopeId,
        account_id: params.sourceAccountId,
        amount: params.amountMinor,
        currency: BASE_CURRENCY,
        kind: "card_charge_transfer",
        description: params.description,
        link_id: params.linkId,
      },
    ]);
    if (error) return { ok: false, reason: error.message };
  } else if (
    params.paySource === "card_budget" &&
    params.resolved.cardBudgetMoved
  ) {
    const { error } = await supabase.from("transactions").insert([
      {
        household_id: params.householdId,
        occurred_at: params.chargedOn,
        envelope_id: params.resolved.cardBudgetEnvelopeId,
        account_id: params.resolved.cardBudgetAccountId,
        amount: -params.amountMinor,
        currency: BASE_CURRENCY,
        kind: "card_charge",
        description: params.description,
        category_id: params.categoryId ?? null,
        link_id: params.linkId,
      },
      {
        household_id: params.householdId,
        occurred_at: params.chargedOn,
        envelope_id: params.resolved.ccpEnvelopeId,
        account_id: params.resolved.cardBudgetAccountId,
        amount: params.amountMinor,
        currency: BASE_CURRENCY,
        kind: "card_charge_transfer",
        description: params.description,
        link_id: params.linkId,
      },
    ]);
    if (error) return { ok: false, reason: error.message };
  } else if (params.paySource === "outside") {
    // Paid with money the app never tracked (someone else, cash) - it still lands in For CC
    // Payment so the statement pays the same way as any other allocated charge, but there is no
    // source envelope to debit, and it isn't a household expense for reports (no `spend` kind).
    const { error } = await supabase.from("transactions").insert({
      household_id: params.householdId,
      occurred_at: params.chargedOn,
      envelope_id: params.resolved.ccpEnvelopeId,
      account_id: params.sourceAccountId,
      amount: params.amountMinor,
      currency: BASE_CURRENCY,
      kind: "card_charge_outside",
      description: params.description,
      link_id: params.linkId,
    });
    if (error) return { ok: false, reason: error.message };
  }
  // card_budget && !moved: nothing to write yet - the money isn't in the bank (CC-5).

  return { ok: true };
}

const addCardChargeSchema = z
  .object({
    cardId: z.string().min(1),
    chargedOn: z
      .string()
      .trim()
      .min(1, "Pick a date.")
      .refine((v) => v <= today(), "That date hasn't happened yet."),
    amountMinor: z.number().int().positive("Enter an amount."),
    description: z.string().trim().min(1, "Add a description."),
    categoryId: z.string().min(1).nullable().optional(),
    paySource: z.enum(["envelope", "card_budget", "outside", "unallocated"]),
    sourceEnvelopeId: z.string().min(1).optional(),
    sourceAccountId: z.string().min(1).optional(),
    budgetItemId: z.string().min(1).optional(),
    installments: z.number().int().min(1).optional(),
    repeatMonthly: z.boolean().optional(),
  })
  // CC-2, CC-3: an installment plan and a monthly repeat are mutually exclusive.
  .refine((v) => !(v.installments != null && v.repeatMonthly), {
    message: "Pick installments or a monthly repeat, not both.",
    path: ["installments"],
  })
  // CC-4: exactly one source field for the chosen pay source. An envelope's balance is tracked
  // per account (same as budget_items), so 'envelope' needs both fields, not the envelope alone.
  .refine(
    (v) => {
      if (v.paySource === "envelope")
        return !!v.sourceEnvelopeId && !!v.sourceAccountId && !v.budgetItemId;
      if (v.paySource === "card_budget")
        return !!v.budgetItemId && !v.sourceEnvelopeId && !v.sourceAccountId;
      if (v.paySource === "outside")
        return !!v.sourceAccountId && !v.sourceEnvelopeId && !v.budgetItemId;
      return !v.sourceEnvelopeId && !v.sourceAccountId && !v.budgetItemId;
    },
    { message: "Pick where this charge is paid from.", path: ["paySource"] },
  );

export type AddCardChargeInput = z.infer<typeof addCardChargeSchema>;

// CC-1..CC-5: adds a charge plan, immediately settling only its first occurrence against the
// chosen pay source - any later installment or monthly repeat occurrence starts unallocated and
// is settled on its own via allocateCharge as its own cut-off approaches, rather than drawing
// down today's balance for money that won't bill for months.
export async function addCardCharge(
  input: AddCardChargeInput,
): Promise<Result<{ chargeId: string }>> {
  const parsed = addCardChargeSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const v = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const plan: CardChargePlan = {
    id: "pending",
    cardId: v.cardId,
    chargedOn: v.chargedOn,
    amount: { amountMinor: v.amountMinor, currency: BASE_CURRENCY },
    installments: v.installments ?? null,
    repeatMonthly: v.repeatMonthly ?? false,
    paySource: v.paySource,
    sourceEnvelopeId: v.sourceEnvelopeId ?? null,
    sourceAccountId: v.sourceAccountId ?? null,
    budgetItemId: v.budgetItemId ?? null,
  };
  const [firstOccurrence] = expandChargeOccurrences(plan, v.chargedOn);

  const resolved = await resolveSource(supabase, {
    amountMinor: firstOccurrence.amount.amountMinor,
    paySource: v.paySource,
    sourceEnvelopeId: v.sourceEnvelopeId,
    sourceAccountId: v.sourceAccountId,
    budgetItemId: v.budgetItemId,
  });
  if (!resolved.ok) return resolved;

  const { data: charge, error: chargeError } = await supabase
    .from("card_charges")
    .insert({
      household_id: householdId,
      card_id: v.cardId,
      charged_on: v.chargedOn,
      amount: v.amountMinor,
      description: v.description,
      category_id: v.categoryId ?? null,
      pay_source: v.paySource,
      source_envelope_id: v.sourceEnvelopeId ?? null,
      source_account_id: v.sourceAccountId ?? null,
      budget_item_id: v.budgetItemId ?? null,
      installments: v.installments ?? null,
      repeat_monthly: v.repeatMonthly ?? false,
    })
    .select("id")
    .single();
  if (chargeError) return { ok: false, reason: chargeError.message };
  const chargeId = charge.id as string;

  const written = await writeSourceLedger(supabase, {
    householdId,
    chargedOn: v.chargedOn,
    description: v.description,
    categoryId: v.categoryId,
    amountMinor: firstOccurrence.amount.amountMinor,
    paySource: v.paySource,
    sourceEnvelopeId: v.sourceEnvelopeId,
    sourceAccountId: v.sourceAccountId,
    linkId: chargeId,
    resolved,
  });
  if (!written.ok) return written;

  return { ok: true, chargeId };
}

const allocateChargeSchema = z
  .object({
    chargeId: z.string().min(1),
    occurrenceIndex: z.number().int().min(0),
    paySource: z.enum(["envelope", "card_budget", "outside"]),
    sourceEnvelopeId: z.string().min(1).optional(),
    sourceAccountId: z.string().min(1).optional(),
    budgetItemId: z.string().min(1).optional(),
  })
  // CC-4, CC-7: same one-source-field-per-choice rule as addCardCharge (minus "unallocated" -
  // allocating *to* unallocated isn't a thing).
  .refine(
    (v) => {
      if (v.paySource === "envelope")
        return !!v.sourceEnvelopeId && !!v.sourceAccountId && !v.budgetItemId;
      if (v.paySource === "card_budget")
        return !!v.budgetItemId && !v.sourceEnvelopeId && !v.sourceAccountId;
      return !!v.sourceAccountId && !v.sourceEnvelopeId && !v.budgetItemId;
    },
    { message: "Pick where this charge is paid from.", path: ["paySource"] },
  );

export type AllocateChargeInput = z.infer<typeof allocateChargeSchema>;

// CC-7: assigns one not-allocated (or previously allocated, to re-allocate) occurrence to an
// envelope or card budget with enough money, or to outside money. A re-allocation's old ledger
// entries are only removed once the new source has passed its own checks, so a rejected
// re-allocation leaves the occurrence exactly as it was.
export async function allocateCharge(
  input: AllocateChargeInput,
): Promise<Result<object>> {
  const parsed = allocateChargeSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const v = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: charge } = await supabase
    .from("card_charges")
    .select(
      "id, card_id, charged_on, amount, description, category_id, pay_source, source_envelope_id, source_account_id, budget_item_id, installments, repeat_monthly",
    )
    .eq("id", v.chargeId)
    .single();
  if (!charge) return { ok: false, reason: "Charge not found." };

  const { data: cardRow } = await supabase
    .from("cards")
    .select("id, cutoff_day, due_offset_days")
    .eq("id", charge.card_id)
    .single();
  if (!cardRow) return { ok: false, reason: "Card not found." };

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
  const occurrence = expandChargeOccurrences(plan, charge.charged_on).find(
    (o) => o.occurrenceIndex === v.occurrenceIndex,
  );
  if (!occurrence) {
    return {
      ok: false,
      reason: "That charge doesn't have that many occurrences.",
    };
  }

  // CC-8, CC-9: a paid statement is locked - nothing can be (re-)allocated into it anymore.
  const card: Card = {
    id: cardRow.id,
    cutoffDay: cardRow.cutoff_day,
    dueOffsetDays: cardRow.due_offset_days,
  };
  const { cutoffOn } = statementFor(card, occurrence.occursOn);
  const { data: payment } = await supabase
    .from("statement_payments")
    .select("card_id")
    .eq("card_id", charge.card_id)
    .eq("cutoff_on", cutoffOn)
    .maybeSingle();
  if (payment) return { ok: false, reason: "That statement is already paid." };

  const resolved = await resolveSource(supabase, {
    amountMinor: occurrence.amount.amountMinor,
    paySource: v.paySource,
    sourceEnvelopeId: v.sourceEnvelopeId,
    sourceAccountId: v.sourceAccountId,
    budgetItemId: v.budgetItemId,
    excludeOccurrence: {
      chargeId: v.chargeId,
      occurrenceIndex: v.occurrenceIndex,
    },
  });
  if (!resolved.ok) return resolved;

  const { data: existingAllocation } = await supabase
    .from("charge_allocations")
    .select("id")
    .eq("charge_id", v.chargeId)
    .eq("occurrence_index", v.occurrenceIndex)
    .maybeSingle();
  if (existingAllocation) {
    await supabase
      .from("transactions")
      .delete()
      .eq("link_id", existingAllocation.id);
    await supabase
      .from("charge_allocations")
      .delete()
      .eq("id", existingAllocation.id);
  } else if (v.occurrenceIndex === 0 && charge.pay_source !== "unallocated") {
    await supabase.from("transactions").delete().eq("link_id", v.chargeId);
  }

  const { data: allocation, error: allocationError } = await supabase
    .from("charge_allocations")
    .insert({
      household_id: householdId,
      charge_id: v.chargeId,
      occurrence_index: v.occurrenceIndex,
      pay_source: v.paySource,
      source_envelope_id: v.sourceEnvelopeId ?? null,
      source_account_id: v.sourceAccountId ?? null,
      budget_item_id: v.budgetItemId ?? null,
    })
    .select("id")
    .single();
  if (allocationError) return { ok: false, reason: allocationError.message };

  const written = await writeSourceLedger(supabase, {
    householdId,
    chargedOn: charge.charged_on,
    description: charge.description,
    categoryId: charge.category_id,
    amountMinor: occurrence.amount.amountMinor,
    paySource: v.paySource,
    sourceEnvelopeId: v.sourceEnvelopeId,
    sourceAccountId: v.sourceAccountId,
    linkId: allocation.id,
    resolved,
  });
  if (!written.ok) return written;

  return { ok: true };
}

const undoAllocateChargeSchema = z.object({
  chargeId: z.string().min(1),
  occurrenceIndex: z.number().int().min(0),
});

// CC-7, IV: undo always reverts the occurrence to not-allocated, even when allocateCharge was
// itself a re-allocation - a rare edge case, and "back to unallocated" is still a safe, no-money-
// lost outcome (it can simply be allocated again) rather than needing to replay the prior state.
export async function undoAllocateCharge(
  input: z.infer<typeof undoAllocateChargeSchema>,
): Promise<Result<object>> {
  const parsed = undoAllocateChargeSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { chargeId, occurrenceIndex } = parsed.data;
  const supabase = await createClient();

  const { data: allocation, error: fetchError } = await supabase
    .from("charge_allocations")
    .select("id, created_at")
    .eq("charge_id", chargeId)
    .eq("occurrence_index", occurrenceIndex)
    .maybeSingle();
  if (fetchError || !allocation) {
    return { ok: false, reason: "This can no longer be undone." };
  }
  if (!isWithinUndoWindow(new Date(allocation.created_at), new Date())) {
    return { ok: false, reason: "This can no longer be undone." };
  }

  const { error: deleteTransactionsError } = await supabase
    .from("transactions")
    .delete()
    .eq("link_id", allocation.id);
  if (deleteTransactionsError) {
    return { ok: false, reason: deleteTransactionsError.message };
  }
  const { error: deleteAllocationError } = await supabase
    .from("charge_allocations")
    .delete()
    .eq("id", allocation.id);
  if (deleteAllocationError) {
    return { ok: false, reason: deleteAllocationError.message };
  }

  return { ok: true };
}

// CC-9: the allocated total is withdrawn from For CC Payment across whichever account(s) it's
// actually sitting in (largest balance first) - the money could have landed there from several
// different accounts, one per allocated occurrence's own source.
async function withdrawFromCcPayment(
  supabase: SupabaseClient,
  params: {
    householdId: string;
    ccpEnvelopeId: string;
    amountMinor: number;
    occurredAt: string;
    description: string;
    linkId: string;
  },
): Promise<Result<{ transactionIds: string[] }>> {
  const { data: rows } = await supabase
    .from("transactions")
    .select("account_id, amount")
    .eq("envelope_id", params.ccpEnvelopeId);
  const byAccount = new Map<string, number>();
  for (const row of rows ?? []) {
    byAccount.set(
      row.account_id,
      (byAccount.get(row.account_id) ?? 0) + row.amount,
    );
  }
  const sorted = [...byAccount.entries()]
    .filter(([, balance]) => balance > 0)
    .sort((a, b) => b[1] - a[1]);

  let left = params.amountMinor;
  const inserts: Record<string, unknown>[] = [];
  for (const [accountId, balance] of sorted) {
    if (left <= 0) break;
    const take = Math.min(left, balance);
    inserts.push({
      household_id: params.householdId,
      occurred_at: params.occurredAt,
      envelope_id: params.ccpEnvelopeId,
      account_id: accountId,
      amount: -take,
      currency: BASE_CURRENCY,
      kind: "card_statement_payment",
      description: params.description,
      link_id: params.linkId,
    });
    left -= take;
  }
  if (left > 0) {
    return {
      ok: false,
      reason: "For CC Payment doesn't have enough to cover this statement.",
    };
  }

  const { data, error } = await supabase
    .from("transactions")
    .insert(inserts)
    .select("id");
  if (error) return { ok: false, reason: error.message };
  return { ok: true, transactionIds: (data ?? []).map((r) => r.id as string) };
}

const markStatementPaidSchema = z.object({
  cardId: z.string().min(1),
  cutoffOn: z.string().min(1),
});

// CC-8, CC-9: refuses while any occurrence is unallocated or still waiting on its payroll, then
// records the payment and draws its total out of For CC Payment.
export async function markStatementPaid(
  input: z.infer<typeof markStatementPaidSchema>,
): Promise<Result<{ transactionIds: string[] }>> {
  const parsed = markStatementPaidSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { cardId, cutoffOn } = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: existingPayment } = await supabase
    .from("statement_payments")
    .select("card_id")
    .eq("card_id", cardId)
    .eq("cutoff_on", cutoffOn)
    .maybeSingle();
  if (existingPayment)
    return { ok: false, reason: "That statement is already paid." };

  const { groups } = await loadStatementGroups(supabase);
  const group = groups.get(`${cardId}|${cutoffOn}`);
  if (!group || group.occurrences.length === 0) {
    return { ok: false, reason: "Nothing to pay on that statement." };
  }

  const cardBudgetPayrollMap = await loadCardBudgetPayrollMap(supabase);
  const allocated: AllocatedOccurrence[] = group.occurrences.map(
    ({ source }) => ({
      paySource: source.paySource,
      awaitingPayroll:
        source.paySource === "card_budget" &&
        !(cardBudgetPayrollMap.get(source.budgetItemId ?? "")?.moved ?? false),
    }),
  );
  const gate = canMarkStatementPaid(allocated);
  if (!gate.ok) {
    return {
      ok: false,
      reason:
        gate.reason === "unallocated"
          ? "Allocate every charge on this statement first."
          : "This statement is waiting on a payroll that hasn't moved to the bank yet.",
    };
  }

  const effectiveOccurrences: ChargeOccurrence[] = group.occurrences.map(
    ({ occurrence, source }) => ({
      ...occurrence,
      paySource: source.paySource,
    }),
  );
  const plan = planMarkPaid(cardId, cutoffOn, effectiveOccurrences);

  const ccpEnvelopeId = await ccPaymentEnvelopeId(supabase);
  if (!ccpEnvelopeId) {
    return {
      ok: false,
      reason: "Create a For CC Payment envelope first, in Setup.",
    };
  }

  const { data: paymentRow, error: paymentError } = await supabase
    .from("statement_payments")
    .insert({
      household_id: householdId,
      card_id: cardId,
      cutoff_on: cutoffOn,
      amount: plan.amount.amountMinor,
    })
    .select("id")
    .single();
  if (paymentError) return { ok: false, reason: paymentError.message };

  const withdrawal = await withdrawFromCcPayment(supabase, {
    householdId,
    ccpEnvelopeId,
    amountMinor: plan.amount.amountMinor,
    occurredAt: today(),
    description: `${cutoffOn} statement payment`,
    linkId: paymentRow.id,
  });
  if (!withdrawal.ok) {
    await supabase.from("statement_payments").delete().eq("id", paymentRow.id);
    return withdrawal;
  }

  return { ok: true, transactionIds: withdrawal.transactionIds };
}

const undoStatementPaymentSchema = z.object({
  cardId: z.string().min(1),
  cutoffOn: z.string().min(1),
});

// IV: same ~10s undo window as any other action - reverses the withdrawal and unlocks the
// statement for allocation again.
export async function undoStatementPayment(
  input: z.infer<typeof undoStatementPaymentSchema>,
): Promise<Result<object>> {
  const parsed = undoStatementPaymentSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const { cardId, cutoffOn } = parsed.data;
  const supabase = await createClient();

  const { data: payment, error: fetchError } = await supabase
    .from("statement_payments")
    .select("id, created_at")
    .eq("card_id", cardId)
    .eq("cutoff_on", cutoffOn)
    .maybeSingle();
  if (fetchError || !payment) {
    return { ok: false, reason: "This can no longer be undone." };
  }
  if (!isWithinUndoWindow(new Date(payment.created_at), new Date())) {
    return { ok: false, reason: "This can no longer be undone." };
  }

  const { error: deleteTransactionsError } = await supabase
    .from("transactions")
    .delete()
    .eq("link_id", payment.id);
  if (deleteTransactionsError) {
    return { ok: false, reason: deleteTransactionsError.message };
  }
  const { error: deletePaymentError } = await supabase
    .from("statement_payments")
    .delete()
    .eq("id", payment.id);
  if (deletePaymentError) {
    return { ok: false, reason: deletePaymentError.message };
  }

  return { ok: true };
}
