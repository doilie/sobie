"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

const updateSettingsSchema = z.object({
  lowDailyThresholdMinor: z.number().int().min(0),
  streakTarget: z.number().int().min(0),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

type UpdateSettingsResult = { ok: true } | { ok: false; reason: string };

// SP-7: low_daily_threshold/streak_target (data-model.md) start unset for a new household - no
// row is created at first sign-in - so this upserts rather than requiring one to exist already.
export async function updateSettings(
  input: UpdateSettingsInput,
): Promise<UpdateSettingsResult> {
  const parsed = updateSettingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { error } = await supabase.from("settings").upsert(
    {
      household_id: householdId,
      low_daily_threshold: parsed.data.lowDailyThresholdMinor,
      streak_target: parsed.data.streakTarget,
    },
    { onConflict: "household_id" },
  );
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}
