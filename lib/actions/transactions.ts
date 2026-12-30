"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { isWithinUndoWindow } from "@/lib/engine/undo";
import { createClient } from "@/lib/supabase/server";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const occurredAtSchema = z
  .string()
  .trim()
  .min(1, "Pick a date.")
  .refine((v) => v <= today(), "That date hasn't happened yet.");

type TransactionResult =
  { ok: true; transactionId: string } | { ok: false; reason: string };

async function insertTransaction(input: {
  envelopeId: string;
  accountId: string;
  amountMinor: number;
  occurredAt: string;
  kind: "spend" | "add_money";
  description: string;
  categoryId?: string | null;
}): Promise<TransactionResult> {
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: account, error: accountError } = await supabase
    .from("accounts")
    .select("currency")
    .eq("id", input.accountId)
    .single();
  if (accountError) return { ok: false, reason: accountError.message };

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      household_id: householdId,
      occurred_at: input.occurredAt,
      envelope_id: input.envelopeId,
      account_id: input.accountId,
      amount: input.amountMinor,
      currency: account.currency,
      kind: input.kind,
      description: input.description,
      category_id: input.categoryId ?? null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, transactionId: data.id };
}

const logSpendSchema = z.object({
  envelopeId: z.string().uuid(),
  accountId: z.string().uuid(),
  amountMinor: z.number().int().positive(),
  occurredAt: occurredAtSchema,
  categoryId: z.string().uuid().nullable().optional(),
  description: z.string().trim().max(200).optional(),
});

export type LogSpendInput = z.infer<typeof logSpendSchema>;

// SP-5: logging spending takes the amount from the chosen envelope and account - a transaction
// is signed negative, same as accountBalance/envelopeBalance's plain-sum convention.
export async function logSpend(
  input: LogSpendInput,
): Promise<TransactionResult> {
  const parsed = logSpendSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  return insertTransaction({
    envelopeId: parsed.data.envelopeId,
    accountId: parsed.data.accountId,
    amountMinor: -parsed.data.amountMinor,
    occurredAt: parsed.data.occurredAt,
    kind: "spend",
    description: parsed.data.description || "Spend",
    categoryId: parsed.data.categoryId,
  });
}

const addMoneySchema = z.object({
  envelopeId: z.string().uuid(),
  accountId: z.string().uuid(),
  amountMinor: z.number().int().positive(),
  occurredAt: occurredAtSchema,
  description: z.string().trim().max(200).optional(),
});

export type AddMoneyInput = z.infer<typeof addMoneySchema>;

// SP-6: adding money puts it into a chosen envelope and account.
export async function addMoney(
  input: AddMoneyInput,
): Promise<TransactionResult> {
  const parsed = addMoneySchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  return insertTransaction({
    envelopeId: parsed.data.envelopeId,
    accountId: parsed.data.accountId,
    amountMinor: parsed.data.amountMinor,
    occurredAt: parsed.data.occurredAt,
    kind: "add_money",
    description: parsed.data.description || "Add money",
  });
}

const undoTransactionSchema = z.object({ transactionId: z.string().uuid() });

type UndoResult = { ok: true } | { ok: false; reason: string };

// Constitution IV: undo is offered only right after the action, from its toast. The toast
// itself only carries the transaction's id (contracts/server-actions.md calls this the "undo
// token"), so validity is re-checked here against the row's own created_at rather than trusting
// the client's clock.
export async function undoTransaction(
  input: z.infer<typeof undoTransactionSchema>,
): Promise<UndoResult> {
  const parsed = undoTransactionSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();

  const { data: row, error: fetchError } = await supabase
    .from("transactions")
    .select("created_at")
    .eq("id", parsed.data.transactionId)
    .single();
  if (fetchError) return { ok: false, reason: "This can no longer be undone." };

  if (!isWithinUndoWindow(new Date(row.created_at), new Date())) {
    return { ok: false, reason: "This can no longer be undone." };
  }

  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", parsed.data.transactionId);
  // Backdating past the history lock (constitution III) is still a valid logSpend/addMoney
  // (corrections are new transactions), but it does mean the DB trigger refuses this delete -
  // surface that the same way as an expired token rather than letting the raw error through.
  if (error) return { ok: false, reason: "This can no longer be undone." };
  return { ok: true };
}
