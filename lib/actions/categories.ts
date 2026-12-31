"use server";

import { z } from "zod";
import { currentHouseholdId } from "@/lib/db/household";
import { createClient } from "@/lib/supabase/server";

type Result<T> = ({ ok: true } & T) | { ok: false; reason: string };

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Enter a category name.").max(60),
  icon: z.string().trim().max(10).optional(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

// UX-2: returns the existing category instead of a duplicate when `name` already matches one,
// compared without regard to case or surrounding spaces (data-model.md `categories.name`). The
// unique index `categories_household_id_name_key` is the actual guarantee against a race
// between the lookup below and the insert - a 23505 from it is handled the same way, not
// surfaced as an error.
export async function createCategory(
  input: CreateCategoryInput,
): Promise<Result<{ category: { id: string; name: string } }>> {
  const parsed = createCategorySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: parsed.error.issues[0].message };
  }
  const { name, icon } = parsed.data;
  const supabase = await createClient();
  const householdId = await currentHouseholdId(supabase);

  const { data: existing } = await supabase
    .from("categories")
    .select("id, name")
    .ilike("name", name)
    .maybeSingle();
  if (existing) return { ok: true, category: existing };

  const { data, error } = await supabase
    .from("categories")
    .insert({ household_id: householdId, name, icon: icon ?? null })
    .select("id, name")
    .single();
  if (!error) return { ok: true, category: data };

  if (error.code === "23505") {
    const { data: raceWinner } = await supabase
      .from("categories")
      .select("id, name")
      .ilike("name", name)
      .single();
    if (raceWinner) return { ok: true, category: raceWinner };
  }
  return { ok: false, reason: error.message };
}
