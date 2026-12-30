import type { SupabaseClient } from "@supabase/supabase-js";

// profiles_select's RLS policy already resolves to this same household for the caller's own
// row (current_household() reads profiles by auth.uid() internally), so this plain select
// returns under RLS without needing a separate RPC grant.
export async function currentHouseholdId(
  supabase: SupabaseClient,
): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const { data, error } = await supabase
    .from("profiles")
    .select("household_id")
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  return data.household_id as string;
}
