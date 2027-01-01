import { NextResponse } from "next/server";
import { isWithinGracePeriod } from "@/lib/auth/delete-grace-period";
import { decidePostLoginRedirect } from "@/lib/auth/post-login-redirect";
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
        const withinGracePeriod = isWithinGracePeriod({
          deletedAt: household?.deleted_at ?? null,
          now: Date.now(),
        });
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

    const { count } = await supabase
      .from("banks")
      .select("id", { count: "exact", head: true });
    return NextResponse.redirect(
      `${origin}${decidePostLoginRedirect({ bankCount: count ?? 0 })}`,
    );
  }

  return NextResponse.redirect(`${origin}/envelopes`);
}
