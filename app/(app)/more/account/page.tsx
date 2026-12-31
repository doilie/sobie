import { AccountSettings } from "@/components/account/AccountSettings";
import { createClient } from "@/lib/supabase/server";

export default async function AccountPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, time_zone")
    .eq("user_id", user?.id ?? "")
    .maybeSingle();

  return (
    <AccountSettings
      email={user?.email ?? ""}
      displayName={profile?.display_name ?? ""}
      timeZone={profile?.time_zone ?? "Asia/Manila"}
      timeZones={Intl.supportedValuesOf("timeZone")}
    />
  );
}
