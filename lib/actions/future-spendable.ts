"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import {
  envelopeAccountBreakdown,
  type Transaction,
} from "@/lib/engine/ledger";
import { planRelease } from "@/lib/engine/future-spendable";
import { createClient } from "@/lib/supabase/server";

const releaseFutureSpendableLineSchema = z.object({
  accountId: z.string().uuid(),
  amountMinor: z.number().int().positive(),
  toAccountId: z.string().uuid(),
});

const releaseFutureSpendableSchema = z.object({
  envelopeId: z.string().uuid(),
  occurredOn: z.string().min(1),
  lines: z.array(releaseFutureSpendableLineSchema).min(1),
});

export type ReleaseFutureSpendableInput = z.infer<
  typeof releaseFutureSpendableSchema
>;

type ReleaseFutureSpendableResult =
  { ok: true } | { ok: false; reason: string };

// FS-2: manual, owner-initiated release - one or more of the envelope's accounts at a time,
// each independently routable to a target account in its release_target_envelope_id, dated
// whenever the owner actually made the matching transfer (today, earlier, or later than the
// envelope's planned release_on - there's no automatic/scheduled path, research.md §13).
export async function releaseFutureSpendable(
  input: ReleaseFutureSpendableInput,
): Promise<ReleaseFutureSpendableResult> {
  const parsed = releaseFutureSpendableSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { envelopeId, occurredOn, lines } = parsed.data;

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: envelope, error: envelopeError } = await supabase
    .from("envelopes")
    .select("id, kind, release_target_envelope_id")
    .eq("id", envelopeId)
    .single();
  if (envelopeError || !envelope) {
    return { ok: false, reason: "Envelope not found." };
  }
  if (
    envelope.kind !== "future_spendable" ||
    !envelope.release_target_envelope_id
  ) {
    return { ok: false, reason: "This envelope has no release target." };
  }

  const { data: rows, error: txError } = await supabase
    .from("transactions")
    .select("envelope_id, account_id, amount, currency")
    .eq("envelope_id", envelopeId);
  if (txError) return { ok: false, reason: txError.message };

  const transactions: Transaction[] = (rows ?? []).map((r) => ({
    envelopeId: r.envelope_id,
    accountId: r.account_id,
    amountMinor: r.amount,
    currency: r.currency,
  }));
  const breakdown = envelopeAccountBreakdown(envelopeId, transactions);

  for (const line of lines) {
    const available =
      breakdown.find((b) => b.accountId === line.accountId)?.amount
        .amountMinor ?? 0;
    if (available < line.amountMinor) {
      return { ok: false, reason: "insufficient balance" };
    }
  }

  const currencyByAccount = new Map(
    breakdown.map((b) => [b.accountId, b.amount.currency]),
  );
  const releaseLines = lines.map((line) => ({
    accountId: line.accountId,
    amount: {
      amountMinor: line.amountMinor,
      currency: currencyByAccount.get(line.accountId) ?? "PHP",
    },
    toAccountId: line.toAccountId,
  }));
  const writes = planRelease(
    envelopeId,
    envelope.release_target_envelope_id,
    releaseLines,
  );

  const linkIds = new Map<string, string>();
  for (const write of writes) {
    if (!linkIds.has(write.linkKey)) linkIds.set(write.linkKey, randomUUID());
  }

  const { error } = await supabase.from("transactions").insert(
    writes.map((write) => ({
      household_id: householdId,
      occurred_at: occurredOn,
      envelope_id: write.envelopeId,
      account_id: write.accountId,
      amount: write.amountMinor,
      currency: write.currency,
      kind: "future_spendable_release",
      description: write.description,
      link_id: linkIds.get(write.linkKey),
    })),
  );
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
