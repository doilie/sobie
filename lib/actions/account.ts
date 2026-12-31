"use server";

import { z } from "zod";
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
