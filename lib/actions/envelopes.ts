"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import {
  envelopeAccountBreakdown,
  type Transaction,
} from "@/lib/engine/ledger";
import { createClient } from "@/lib/supabase/server";

const moveBetweenEnvelopesSchema = z
  .object({
    fromEnvelopeId: z.string().uuid(),
    toEnvelopeId: z.string().uuid(),
    accountId: z.string().uuid(),
    amountMinor: z.number().int().positive(),
  })
  .refine((v) => v.fromEnvelopeId !== v.toEnvelopeId, {
    message: "Pick two different envelopes.",
    path: ["toEnvelopeId"],
  });

type MoveBetweenEnvelopesResult =
  | { ok: true; transactionIds: [string, string] }
  | { ok: false; reason: string };

// EN-2: writes both sides of the move as transactions sharing a fresh link_id, both on the same
// accountId the caller gave — that's what keeps the account's own total unchanged (one row
// negative, one positive, same account), as opposed to a real bank transfer between accounts.
export async function moveBetweenEnvelopes(
  input: z.infer<typeof moveBetweenEnvelopesSchema>,
): Promise<MoveBetweenEnvelopesResult> {
  const parsed = moveBetweenEnvelopesSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { fromEnvelopeId, toEnvelopeId, accountId, amountMinor } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: account, error: accountError } = await supabase
    .from("accounts")
    .select("currency")
    .eq("id", accountId)
    .single();
  if (accountError) return { ok: false, reason: accountError.message };

  const { data: rows, error: txError } = await supabase
    .from("transactions")
    .select("envelope_id, account_id, amount, currency")
    .eq("envelope_id", fromEnvelopeId);
  if (txError) return { ok: false, reason: txError.message };

  const transactions: Transaction[] = (rows ?? []).map((r) => ({
    envelopeId: r.envelope_id,
    accountId: r.account_id,
    amountMinor: r.amount,
    currency: r.currency,
  }));
  const available =
    envelopeAccountBreakdown(fromEnvelopeId, transactions).find(
      (b) => b.accountId === accountId,
    )?.amount.amountMinor ?? 0;
  if (available < amountMinor) {
    return { ok: false, reason: "insufficient balance" };
  }

  const linkId = randomUUID();
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("transactions")
    .insert([
      {
        household_id: householdId,
        occurred_at: today,
        envelope_id: fromEnvelopeId,
        account_id: accountId,
        amount: -amountMinor,
        currency: account.currency,
        kind: "transfer",
        description: "Move between envelopes",
        link_id: linkId,
      },
      {
        household_id: householdId,
        occurred_at: today,
        envelope_id: toEnvelopeId,
        account_id: accountId,
        amount: amountMinor,
        currency: account.currency,
        kind: "transfer",
        description: "Move between envelopes",
        link_id: linkId,
      },
    ])
    .select("id");
  if (error) return { ok: false, reason: error.message };
  return { ok: true, transactionIds: [data[0].id, data[1].id] };
}
