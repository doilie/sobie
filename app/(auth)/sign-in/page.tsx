"use client";

import { createClient } from "@/lib/supabase/client";

export default function SignInPage() {
  async function signInWithGoogle() {
    const supabase = createClient();
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "1.5rem",
      }}
    >
      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: "2rem" }}>
        Sobie
      </h1>
      <button
        type="button"
        onClick={signInWithGoogle}
        style={{
          borderRadius: "var(--radius-control)",
          border: "1px solid var(--color-border)",
          padding: "0.75rem 1.5rem",
          background: "var(--color-gold)",
          font: "inherit",
          fontWeight: 600,
        }}
      >
        Sign in with Google
      </button>
    </main>
  );
}
