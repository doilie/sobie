import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);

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
