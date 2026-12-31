import { SetupGuide } from "@/components/setup/SetupGuide";
import { createClient } from "@/lib/supabase/server";

export default async function SetupPage() {
  const supabase = await createClient();
  const [
    { data: banks },
    { data: accounts },
    { data: currencies },
    { data: groups },
    { data: envelopes },
  ] = await Promise.all([
    supabase.from("banks").select("id, name").order("name"),
    supabase.from("accounts").select("id, name, bank_id").order("name"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals")
      .order("code"),
    supabase.from("envelope_groups").select("id, name").order("sort"),
    supabase.from("envelopes").select("id, name, kind, group_id").order("name"),
  ]);

  return (
    <SetupGuide
      banks={banks ?? []}
      accounts={accounts ?? []}
      currencies={currencies ?? []}
      groups={groups ?? []}
      envelopes={envelopes ?? []}
    />
  );
}
