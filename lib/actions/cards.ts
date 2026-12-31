"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { BASE_CURRENCY } from "@/lib/engine/money";
import {
  cardBudgetRemaining,
  expandChargeOccurrences,
  type CardChargePlan,
} from "@/lib/engine/cards";
import type { BudgetItem } from "@/lib/engine/payroll";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type Result<T> = ({ ok: true } & T) | { ok: false; reason: string };

function today(): string {
  return new Date().toISOString().slice(0, 10);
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

// CC-1..CC-5: adds a charge plan, immediately settling only its first occurrence against the
// chosen pay source - any later installment or monthly repeat occurrence starts unallocated and
// is settled on its own via allocateCharge (T067) as its own cut-off approaches, rather than
// drawing down today's balance for money that won't bill for months.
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

  if (v.paySource === "envelope") {
    const balance = await envelopeAccountBalance(
      supabase,
      v.sourceEnvelopeId!,
      v.sourceAccountId!,
    );
    if (balance < firstOccurrence.amount.amountMinor) {
      return {
        ok: false,
        reason: "Not enough in that envelope there.",
      };
    }
  }

  let budgetItemAccountId: string | null = null;
  let cardBudgetMoved = false;
  let cardBudgetEnvelopeId: string | null = null;
  if (v.paySource === "card_budget") {
    const { data: budgetItem } = await supabase
      .from("budget_items")
      .select("id, amount, account_id, section_id")
      .eq("id", v.budgetItemId!)
      .single();
    if (!budgetItem) return { ok: false, reason: "Budget item not found." };
    budgetItemAccountId = budgetItem.account_id;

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

    const { data: existingCharges } = await supabase
      .from("card_charges")
      .select("id, charged_on, amount, installments, repeat_monthly")
      .eq("budget_item_id", v.budgetItemId!)
      .eq("pay_source", "card_budget");
    const existingOccurrences = (existingCharges ?? []).map((c) => {
      const existingPlan: CardChargePlan = {
        id: c.id,
        cardId: v.cardId,
        chargedOn: c.charged_on,
        amount: { amountMinor: c.amount, currency: BASE_CURRENCY },
        installments: c.installments,
        repeatMonthly: c.repeat_monthly,
        paySource: "card_budget",
        sourceEnvelopeId: null,
        sourceAccountId: null,
        budgetItemId: v.budgetItemId!,
      };
      return expandChargeOccurrences(existingPlan, c.charged_on)[0];
    });

    const budgetItemForEngine: BudgetItem = {
      id: budgetItem.id,
      amount: { amountMinor: budgetItem.amount, currency: BASE_CURRENCY },
      targetKind: "card_bill",
      targetEnvelopeId: null,
      accountId: budgetItem.account_id,
    };
    const { remaining } = cardBudgetRemaining(
      budgetItemForEngine,
      [...existingOccurrences, firstOccurrence],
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
        .eq("budget_item_id", v.budgetItemId!)
        .maybeSingle();
      if (!envelope) {
        return {
          ok: false,
          reason: "This card budget isn't funded yet.",
        };
      }
      cardBudgetEnvelopeId = envelope.id;
    }
  }

  let ccpEnvelopeId: string | null = null;
  if (
    v.paySource === "envelope" ||
    v.paySource === "outside" ||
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

  const firstAmount = firstOccurrence.amount.amountMinor;

  if (v.paySource === "envelope") {
    const { error } = await supabase.from("transactions").insert([
      {
        household_id: householdId,
        occurred_at: v.chargedOn,
        envelope_id: v.sourceEnvelopeId,
        account_id: v.sourceAccountId,
        amount: -firstAmount,
        currency: BASE_CURRENCY,
        kind: "card_charge",
        description: v.description,
        category_id: v.categoryId ?? null,
        link_id: chargeId,
      },
      {
        household_id: householdId,
        occurred_at: v.chargedOn,
        envelope_id: ccpEnvelopeId,
        account_id: v.sourceAccountId,
        amount: firstAmount,
        currency: BASE_CURRENCY,
        kind: "card_charge_transfer",
        description: v.description,
        link_id: chargeId,
      },
    ]);
    if (error) return { ok: false, reason: error.message };
  } else if (v.paySource === "card_budget" && cardBudgetMoved) {
    const { error } = await supabase.from("transactions").insert([
      {
        household_id: householdId,
        occurred_at: v.chargedOn,
        envelope_id: cardBudgetEnvelopeId,
        account_id: budgetItemAccountId,
        amount: -firstAmount,
        currency: BASE_CURRENCY,
        kind: "card_charge",
        description: v.description,
        category_id: v.categoryId ?? null,
        link_id: chargeId,
      },
      {
        household_id: householdId,
        occurred_at: v.chargedOn,
        envelope_id: ccpEnvelopeId,
        account_id: budgetItemAccountId,
        amount: firstAmount,
        currency: BASE_CURRENCY,
        kind: "card_charge_transfer",
        description: v.description,
        link_id: chargeId,
      },
    ]);
    if (error) return { ok: false, reason: error.message };
  } else if (v.paySource === "outside") {
    // Paid with money the app never tracked (someone else, cash) - it still lands in For CC
    // Payment so the statement pays the same way as any other allocated charge, but there is no
    // source envelope to debit, and it isn't a household expense for reports (no `spend` kind).
    const { error } = await supabase.from("transactions").insert({
      household_id: householdId,
      occurred_at: v.chargedOn,
      envelope_id: ccpEnvelopeId,
      account_id: v.sourceAccountId,
      amount: firstAmount,
      currency: BASE_CURRENCY,
      kind: "card_charge_outside",
      description: v.description,
      link_id: chargeId,
    });
    if (error) return { ok: false, reason: error.message };
  }

  return { ok: true, chargeId };
}
