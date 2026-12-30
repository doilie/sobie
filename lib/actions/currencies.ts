"use server";

import { z } from "zod";
import { refuseCurrencyDeletion } from "@/lib/engine/currencies";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { ok: true } | { ok: false; reason: string };

const upsertCurrencySchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,8}$/, "Currency code must be 2-8 letters"),
  symbol: z.string().trim().min(1).max(4),
  // The rate a household types in, e.g. 0.39 for JPY -> PHP; stored as EN-3's integer micro-rate.
  rate: z.number().positive(),
  decimals: z.number().int().min(0).max(3),
});

export type UpsertCurrencyInput = z.infer<typeof upsertCurrencySchema>;

const deleteCurrencySchema = z.object({ currencyCode: z.string() });

// Half-up, matching constitution I's rounding convention for the one place a household's
// typed-in decimal rate is converted to the stored integer micro-rate.
function toRateToBaseMicro(rate: number): number {
  return Math.round(rate * 1_000_000);
}

export async function upsertCurrency(
  input: UpsertCurrencyInput,
): Promise<ActionResult> {
  const parsed = upsertCurrencySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { code, symbol, rate, decimals } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { error } = await supabase.from("currencies").upsert(
    {
      household_id: householdId,
      code,
      symbol,
      rate_to_base_micro: toRateToBaseMicro(rate),
      decimals,
    },
    { onConflict: "household_id,code" },
  );
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

export async function deleteCurrency(
  input: z.infer<typeof deleteCurrencySchema>,
): Promise<ActionResult> {
  const parsed = deleteCurrencySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { currencyCode } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { count, error: countError } = await supabase
    .from("accounts")
    .select("id", { count: "exact", head: true })
    .eq("household_id", householdId)
    .eq("currency", currencyCode);
  if (countError) return { ok: false, reason: countError.message };

  const refusal = refuseCurrencyDeletion(currencyCode, count ?? 0);
  if (refusal) return refusal;

  const { error } = await supabase
    .from("currencies")
    .delete()
    .eq("household_id", householdId)
    .eq("code", currencyCode);
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
