import { GeneralSettings } from "@/components/settings/GeneralSettings";
import { formatMoney } from "@/lib/engine/money";
import { createClient } from "@/lib/supabase/server";

export default async function SettingsPage() {
  const supabase = await createClient();

  const [{ data: settings }, { data: php }] = await Promise.all([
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
  const thresholdMinor = settings?.low_daily_threshold ?? 0;
  const thresholdFormatted = php
    ? formatMoney({ amountMinor: thresholdMinor, currency: "PHP" }, php)
    : String(thresholdMinor);

  return (
    <GeneralSettings
      thresholdFormatted={thresholdFormatted}
      thresholdMajor={(thresholdMinor / 10 ** decimals).toFixed(decimals)}
      streakTarget={settings?.streak_target ?? 0}
      phpDecimals={decimals}
    />
  );
}
