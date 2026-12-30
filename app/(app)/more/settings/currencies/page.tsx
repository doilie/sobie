import { CurrenciesSettings } from "@/components/settings/CurrenciesSettings";
import { createClient } from "@/lib/supabase/server";

export default async function CurrenciesSettingsPage() {
  const supabase = await createClient();
  const { data: currencies } = await supabase
    .from("currencies")
    .select("code, symbol, rate_to_base_micro, decimals")
    .order("code");

  return <CurrenciesSettings initialCurrencies={currencies ?? []} />;
}
