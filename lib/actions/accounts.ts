"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

type CreateBankResult =
  | { ok: true; bank: { id: string; name: string } }
  | { ok: false; reason: string };

const createBankSchema = z.object({
  name: z.string().trim().min(1, "Enter a bank name.").max(60),
});

// Not in contracts/server-actions.md, which only drafts createAccount: a bank has to exist
// before an account can reference it, and nothing else in the draft creates one.
export async function createBank(
  input: z.infer<typeof createBankSchema>,
): Promise<CreateBankResult> {
  const parsed = createBankSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data, error } = await supabase
    .from("banks")
    .insert({ household_id: householdId, name: parsed.data.name })
    .select("id, name")
    .single();
  if (error) return { ok: false, reason: error.message };
  return { ok: true, bank: data };
}

const createAccountSchema = z.object({
  bankId: z.string().uuid(),
  name: z.string().trim().min(1, "Enter an account name.").max(60),
  currency: z.string().trim().toUpperCase(),
  liquidity: z.enum(["liquid", "long_term", "invested"]),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;

type CreateAccountResult =
  | { ok: true; account: { id: string; name: string } }
  | { ok: false; reason: string };

export async function createAccount(
  input: CreateAccountInput,
): Promise<CreateAccountResult> {
  const parsed = createAccountSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { bankId, name, currency, liquidity } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data, error } = await supabase
    .from("accounts")
    .insert({
      household_id: householdId,
      bank_id: bankId,
      name,
      currency,
      liquidity,
    })
    .select("id, name")
    .single();
  if (error) {
    // 23503: FK violation on (household_id, currency) -> currencies — EN-5's "currency unknown".
    if (error.code === "23503") {
      return { ok: false, reason: "That currency does not exist yet." };
    }
    return { ok: false, reason: error.message };
  }
  return { ok: true, account: data };
}
