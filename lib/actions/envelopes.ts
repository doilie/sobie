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

const moveBetweenAccountsSchema = z
  .object({
    envelopeId: z.string().uuid(),
    fromAccountId: z.string().uuid(),
    toAccountId: z.string().uuid(),
    amountMinor: z.number().int().positive(),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    message: "Pick two different accounts.",
    path: ["toAccountId"],
  });

type MoveBetweenAccountsResult =
  | { ok: true; transactionIds: [string, string] }
  | { ok: false; reason: string };

// EN-6: mirrors moveBetweenEnvelopes but holds the envelope fixed and moves between two of its
// accounts instead - both sides must share a currency, since a transfer row can't convert.
export async function moveBetweenAccounts(
  input: z.infer<typeof moveBetweenAccountsSchema>,
): Promise<MoveBetweenAccountsResult> {
  const parsed = moveBetweenAccountsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { envelopeId, fromAccountId, toAccountId, amountMinor } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: accounts, error: accountsError } = await supabase
    .from("accounts")
    .select("id, currency")
    .in("id", [fromAccountId, toAccountId]);
  if (accountsError) return { ok: false, reason: accountsError.message };
  const fromAccount = accounts?.find((a) => a.id === fromAccountId);
  const toAccount = accounts?.find((a) => a.id === toAccountId);
  if (!fromAccount || !toAccount) {
    return { ok: false, reason: "Account not found." };
  }
  if (fromAccount.currency !== toAccount.currency) {
    return { ok: false, reason: "Both accounts must use the same currency." };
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
  const available =
    envelopeAccountBreakdown(envelopeId, transactions).find(
      (b) => b.accountId === fromAccountId,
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
        envelope_id: envelopeId,
        account_id: fromAccountId,
        amount: -amountMinor,
        currency: fromAccount.currency,
        kind: "transfer",
        description: "Move between accounts",
        link_id: linkId,
      },
      {
        household_id: householdId,
        occurred_at: today,
        envelope_id: envelopeId,
        account_id: toAccountId,
        amount: amountMinor,
        currency: toAccount.currency,
        kind: "transfer",
        description: "Move between accounts",
        link_id: linkId,
      },
    ])
    .select("id");
  if (error) return { ok: false, reason: error.message };
  return { ok: true, transactionIds: [data[0].id, data[1].id] };
}

const createEnvelopeGroupSchema = z.object({
  name: z.string().trim().min(1, "Enter a group name.").max(60),
});

type CreateEnvelopeGroupResult =
  | { ok: true; group: { id: string; name: string } }
  | { ok: false; reason: string };

// Not in contracts/server-actions.md, same gap as T031's createBank: an envelope needs a group
// to belong to (or an explicit null, for spendable) before T034's setup guide can create one.
export async function createEnvelopeGroup(
  input: z.infer<typeof createEnvelopeGroupSchema>,
): Promise<CreateEnvelopeGroupResult> {
  const parsed = createEnvelopeGroupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { count } = await supabase
    .from("envelope_groups")
    .select("id", { count: "exact", head: true });

  const { data, error } = await supabase
    .from("envelope_groups")
    .insert({
      household_id: householdId,
      name: parsed.data.name,
      sort: count ?? 0,
    })
    .select("id, name")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, group: data };
}

const createEnvelopeSchema = z
  .object({
    groupId: z.string().uuid().nullable(),
    name: z.string().trim().min(1, "Enter an envelope name.").max(60),
    kind: z.enum([
      "spendable",
      "fund",
      "cc_payment",
      "card_budget",
      "future_spendable",
    ]),
    startsOn: z.string().trim().nullable(),
    releaseTargetEnvelopeId: z.string().uuid().optional(),
    releaseOffsetDays: z.number().int().min(0).optional(),
  })
  .refine((v) => v.kind !== "future_spendable" || !!v.releaseTargetEnvelopeId, {
    message: "Choose which spendable envelope this releases into.",
    path: ["releaseTargetEnvelopeId"],
  });

export type CreateEnvelopeInput = z.infer<typeof createEnvelopeSchema>;

type CreateEnvelopeResult =
  | { ok: true; envelope: { id: string; name: string } }
  | { ok: false; reason: string };

// FS-1: a future_spendable envelope also names its release target and offset (default 15 days
// when not given) - both null for every other kind, same as the DB constraint requires.
export async function createEnvelope(
  input: CreateEnvelopeInput,
): Promise<CreateEnvelopeResult> {
  const parsed = createEnvelopeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { groupId, name, kind, startsOn, releaseTargetEnvelopeId } =
    parsed.data;
  const isFutureSpendable = kind === "future_spendable";
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data, error } = await supabase
    .from("envelopes")
    .insert({
      household_id: householdId,
      group_id: groupId,
      name,
      kind,
      starts_on: startsOn || null,
      release_target_envelope_id: isFutureSpendable
        ? releaseTargetEnvelopeId
        : null,
      release_offset_days: isFutureSpendable
        ? (parsed.data.releaseOffsetDays ?? 15)
        : null,
    })
    .select("id, name")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, envelope: data };
}
