import { SetupGuide } from "@/components/setup/SetupGuide";
import { formatMoney } from "@/lib/engine/money";
import { createClient } from "@/lib/supabase/server";

export default async function SetupPage() {
  const supabase = await createClient();
  const [
    { data: banks },
    { data: accounts },
    { data: currencies },
    { data: groups },
    { data: envelopes },
    { data: settingsRow },
    { data: php },
  ] = await Promise.all([
    supabase.from("banks").select("id, name").order("name"),
    supabase.from("accounts").select("id, name, bank_id").order("name"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals")
      .order("code"),
    supabase.from("envelope_groups").select("id, name").order("sort"),
    supabase.from("envelopes").select("id, name, kind, group_id").order("name"),
    supabase
      .from("settings")
      .select("low_daily_threshold, streak_target")
      .maybeSingle(),
    supabase
      .from("currencies")
      .select("code, symbol, decimals")
      .eq("code", "PHP")
      .maybeSingle(),
  ]);

  const decimals = php?.decimals ?? 2;
  const thresholdMinor = settingsRow?.low_daily_threshold ?? 0;
  const thresholdFormatted = php
    ? formatMoney({ amountMinor: thresholdMinor, currency: "PHP" }, php)
    : String(thresholdMinor);

  return (
    <SetupGuide
      banks={banks ?? []}
      accounts={accounts ?? []}
      currencies={currencies ?? []}
      groups={groups ?? []}
      envelopes={envelopes ?? []}
      settings={{
        thresholdFormatted,
        thresholdMajor: (thresholdMinor / 10 ** decimals).toFixed(decimals),
        streakTarget: settingsRow?.streak_target ?? 0,
        phpDecimals: decimals,
      }}
    />
  );
}
