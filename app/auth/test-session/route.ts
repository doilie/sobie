import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Test-only: lets tests/e2e/sign-in.spec.ts establish a session without driving a real Google
// consent screen (research.md's testing decision). Reuses @supabase/ssr's own cookie-writing
// logic via setSession() instead of hand-crafting the session cookie format.
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return new NextResponse(null, { status: 404 });
  }

  const { access_token, refresh_token } = await request.json();
  const supabase = await createClient();
  const { error } = await supabase.auth.setSession({
    access_token,
    refresh_token,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
