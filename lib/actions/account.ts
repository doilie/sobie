"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Enter a display name.")
    .max(100)
    .optional(),
  timeZone: z
    .string()
    .refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), {
      message: "Not a recognised time zone.",
    })
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

type UpdateProfileResult = { ok: true } | { ok: false; reason: string };

// AC-2: email isn't editable here - it comes from Google via auth.users and this only ever
// touches profiles.display_name/time_zone (data-model.md).
export async function updateProfile(
  input: UpdateProfileInput,
): Promise<UpdateProfileResult> {
  const parsed = updateProfileSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  if (
    parsed.data.displayName === undefined &&
    parsed.data.timeZone === undefined
  ) {
    return { ok: true };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, reason: "Not authenticated" };

  const update: Record<string, string> = {};
  if (parsed.data.displayName !== undefined) {
    update.display_name = parsed.data.displayName;
  }
  if (parsed.data.timeZone !== undefined) {
    update.time_zone = parsed.data.timeZone;
  }

  const { error } = await supabase
    .from("profiles")
    .update(update)
    .eq("user_id", user.id);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

const importRowSchema = z.object({
  group: z.string().trim().min(1),
  envelope: z.string().trim().min(1),
  account: z.string().trim().min(1),
  occurredAt: z.string().trim().min(1),
  amountMinor: z.number().int(),
  description: z.string().trim().max(200),
});

const requestImportSchema = z.object({
  rows: z.array(importRowSchema).min(1, "No rows to import."),
});

export type RequestImportInput = z.infer<typeof requestImportSchema>;

type RequestImportResult =
  | { ok: true; importedCount: number; skipped: string[] }
  | { ok: false; reason: string };

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

// AC-4: this only ever runs from a user-initiated upload (components/account/import-sheet.tsx
// parses the spreadsheet client-side and posts the normalised rows here) - never on sign-in or
// any other automatic trigger, so "a new account starts empty" always holds.
//
// A row's account/envelope is matched by exact name against what the household has already set
// up (via the setup guide, T034), rather than auto-creating a bank/currency/liquidity for an
// unrecognised account name - those are real-money properties this import has no reliable way
// to infer from the spreadsheet, so guessing them wrong would be worse than just skipping the
// row and telling the owner what to set up first.
export async function requestImport(
  input: RequestImportInput,
): Promise<RequestImportResult> {
  const parsed = requestImportSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }

  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const [{ data: accounts }, { data: groups }, { data: envelopes }] =
    await Promise.all([
      supabase.from("accounts").select("id, name, currency"),
      supabase.from("envelope_groups").select("id, name"),
      supabase.from("envelopes").select("id, name, group_id"),
    ]);

  const accountByName = new Map(
    (accounts ?? []).map((a) => [a.name, { id: a.id, currency: a.currency }]),
  );
  const groupNameById = new Map((groups ?? []).map((g) => [g.id, g.name]));
  const envelopeByKey = new Map(
    (envelopes ?? [])
      .filter((e) => groupNameById.has(e.group_id))
      .map((e) => [`${groupNameById.get(e.group_id)}::${e.name}`, e.id]),
  );

  const toInsert: {
    household_id: string;
    occurred_at: string;
    envelope_id: string;
    account_id: string;
    amount: number;
    currency: string;
    kind: string;
    description: string;
  }[] = [];
  const skipped = new Set<string>();

  for (const row of parsed.data.rows) {
    const account = accountByName.get(row.account);
    const envelopeId = envelopeByKey.get(`${row.group}::${row.envelope}`);
    if (!account || !envelopeId) {
      skipped.add(
        !account ? `Account "${row.account}"` : `Envelope "${row.envelope}"`,
      );
      continue;
    }
    toInsert.push({
      household_id: householdId,
      occurred_at: row.occurredAt,
      envelope_id: envelopeId,
      account_id: account.id,
      amount: row.amountMinor,
      currency: account.currency,
      kind: "import",
      description: row.description,
    });
  }

  for (const batch of chunk(toInsert, 500)) {
    const { error } = await supabase.from("transactions").insert(batch);
    if (error) return { ok: false, reason: error.message };
  }

  return {
    ok: true,
    importedCount: toInsert.length,
    skipped: [...skipped].sort(),
  };
}

type AccountResult = { ok: true } | { ok: false; reason: string };

// AC-5: hides the household at once - deleted_at is purely an app-level marker (RLS doesn't
// gate on it; only purge_deleted_households(), scheduled via the 20261231090000 migration,
// acts on it, once 30 days have passed). The caller signs the owner out immediately after this
// succeeds, since staying on an authenticated page the household is nominally "deleted" from
// would contradict "at once".
export async function deleteAccount(): Promise<AccountResult> {
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const { error } = await supabase
    .from("households")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", householdId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

// AC-5: "signing in during that time cancels the delete" is driven from app/auth/callback -
// this is the plain clear-the-marker half of that, also reusable as an instant undo right after
// deleteAccount if a caller wants one.
export async function cancelDelete(): Promise<AccountResult> {
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);
  const { error } = await supabase
    .from("households")
    .update({ deleted_at: null })
    .eq("id", householdId);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
