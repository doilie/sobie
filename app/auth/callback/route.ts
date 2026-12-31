import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("household_id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!profile) {
        // AC-5: this user's household was already hard-purged past its 30-day grace period
        // (or this is genuinely their first sign-in and the trigger hasn't landed yet) -
        // either way, "start fresh" means giving them a brand-new, empty one.
        await supabase.rpc("ensure_household");
      } else {
        const { data: household } = await supabase
          .from("households")
          .select("deleted_at")
          .eq("id", profile.household_id)
          .maybeSingle();
        const deletedAt = household?.deleted_at;
        const withinGracePeriod =
          !!deletedAt &&
          Date.now() - new Date(deletedAt).getTime() < 30 * 24 * 60 * 60 * 1000;
        if (withinGracePeriod) {
          // AC-5: "signing in during that time cancels the delete" - restores access right here,
          // before the caller ever sees an authenticated page.
          await supabase
            .from("households")
            .update({ deleted_at: null })
            .eq("id", profile.household_id);
        }
      }
    }

    // AC-1: a brand-new household (no banks yet) lands on the setup guide; everyone else lands
    // on Money for now since Spend (US2, the prototype's default "home" tab) isn't built yet —
    // change this to `/spend` once it exists.
    const { count } = await supabase
      .from("banks")
      .select("id", { count: "exact", head: true });
    if (count === 0) {
      return NextResponse.redirect(`${origin}/more/setup`);
    }
  }

  return NextResponse.redirect(`${origin}/money`);
}
