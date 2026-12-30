import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  // Lands on Money for now since Spend (US2, the prototype's default "home" tab) isn't built
  // yet; change this to `/spend` once it exists.
  return NextResponse.redirect(`${origin}/money`);
}
