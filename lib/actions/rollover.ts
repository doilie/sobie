"use server";

import { randomUUID } from "crypto";
import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import {
  envelopeAccountBreakdown,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { buildSpendingPeriods } from "@/lib/engine/periods";
import {
  applyRollover,
  planRollover,
  type RolloverPlan,
  type SpendableEnvelope,
} from "@/lib/engine/rollover";
import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

type LoadResult =
  { ok: true; plan: RolloverPlan } | { ok: false; reason: string };

// Shared by previewRollover and confirmRollover's own re-validation: both need the exact same
// plan computed from the household's current payrolls/envelopes/transactions, never the plan
// the client sent.
async function loadPlan(
  supabase: SupabaseClient,
  periodEnd: string,
): Promise<LoadResult> {
  const [{ data: payrolls }, { data: envelopes }, { data: transactions }] =
    await Promise.all([
      supabase.from("payrolls").select("pay_date").order("pay_date"),
      supabase
        .from("envelopes")
        .select("id, kind, rolls_into_envelope_id, rolls_into_account_id")
        .eq("kind", "spendable"),
      supabase
        .from("transactions")
        .select("account_id, envelope_id, amount, currency"),
    ]);

  const periods = buildSpendingPeriods(
    (payrolls ?? []).map((p) => ({ date: p.pay_date })),
    today(),
  );
  const period = periods.find((p) => p.end === periodEnd);
  if (!period) {
    return { ok: false, reason: "That period can no longer be found." };
  }

  const ledgerTransactions: LedgerTransaction[] = (transactions ?? []).map(
    (t) => ({
      accountId: t.account_id,
      envelopeId: t.envelope_id,
      amountMinor: t.amount,
      currency: t.currency,
    }),
  );

  const spendableEnvelopes: SpendableEnvelope[] = (envelopes ?? []).map(
    (e) => ({
      id: e.id,
      rollsIntoEnvelopeId: e.rolls_into_envelope_id,
      rollsIntoAccountId: e.rolls_into_account_id,
      accountBalances: envelopeAccountBreakdown(e.id, ledgerTransactions),
    }),
  );

  return { ok: true, plan: planRollover(period, spendableEnvelopes) };
}

async function alreadyRolledOver(
  supabase: SupabaseClient,
  periodEnd: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("rollovers")
    .select("id")
    .eq("period_end", periodEnd)
    .maybeSingle();
  return data !== null;
}

const previewRolloverSchema = z.object({ periodId: z.string().min(1) });

type PreviewResult =
  { ok: true; plan: RolloverPlan } | { ok: false; reason: string };

export async function previewRollover(
  input: z.infer<typeof previewRolloverSchema>,
): Promise<PreviewResult> {
  const parsed = previewRolloverSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();

  if (await alreadyRolledOver(supabase, parsed.data.periodId)) {
    return { ok: false, reason: "This period has already been rolled over." };
  }
  return loadPlan(supabase, parsed.data.periodId);
}

const rolloverLineSchema = z.object({
  envelopeId: z.string(),
  toEnvelopeId: z.string(),
  accountId: z.string(),
  toAccountId: z.string(),
  amount: z.object({ amountMinor: z.number(), currency: z.string() }),
});

const confirmRolloverSchema = z.object({
  periodId: z.string().min(1),
  plan: z.object({
    period: z.object({ start: z.string(), end: z.string() }),
    lines: z.array(rolloverLineSchema),
  }),
});

type ConfirmResult =
  { ok: true; transferIds: string[] } | { ok: false; reason: string };

// IV: money never moves unconfirmed - the submitted plan is never trusted as-is, it's compared
// against a freshly computed one and refused if balances moved since the preview was shown.
export async function confirmRollover(
  input: z.infer<typeof confirmRolloverSchema>,
): Promise<ConfirmResult> {
  const parsed = confirmRolloverSchema.safeParse(input);
  if (!parsed.success)
    return { ok: false, reason: parsed.error.issues[0].message };
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  if (await alreadyRolledOver(supabase, parsed.data.periodId)) {
    return { ok: false, reason: "This period has already been rolled over." };
  }

  const loaded = await loadPlan(supabase, parsed.data.periodId);
  if (!loaded.ok) return loaded;
  if (JSON.stringify(loaded.plan) !== JSON.stringify(parsed.data.plan)) {
    return {
      ok: false,
      reason: "Balances changed since you opened this - review it again.",
    };
  }

  const writes = applyRollover(loaded.plan);
  const linkIds = new Map<string, string>();
  for (const write of writes) {
    if (!linkIds.has(write.linkKey)) linkIds.set(write.linkKey, randomUUID());
  }

  const occurredAt = today();
  const rows = writes.map((write) => ({
    household_id: householdId,
    occurred_at: occurredAt,
    envelope_id: write.envelopeId,
    account_id: write.accountId,
    amount: write.amountMinor,
    currency: write.currency,
    kind: "rollover",
    description: write.description,
    link_id: linkIds.get(write.linkKey),
  }));

  if (rows.length > 0) {
    const { error } = await supabase.from("transactions").insert(rows);
    if (error) return { ok: false, reason: error.message };
  }

  const { error: markError } = await supabase
    .from("rollovers")
    .insert({ household_id: householdId, period_end: parsed.data.periodId });
  if (markError) return { ok: false, reason: markError.message };

  return { ok: true, transferIds: Array.from(new Set(linkIds.values())) };
}
