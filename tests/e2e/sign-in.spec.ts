import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

// Signs in via Supabase's local admin API instead of driving a real Google consent screen
// (research.md's testing decision: avoid real Google OAuth in CI). A magic-link token is
// generated and redeemed server-side to get a session, then handed to the app's test-only
// /auth/test-session route, which calls the same setSession() a real sign-in would use.

function localStatus(): {
  API_URL: string;
  SECRET_KEY: string;
  PUBLISHABLE_KEY: string;
} {
  return JSON.parse(
    execSync("npx supabase status -o json", { encoding: "utf-8" }),
  );
}

test("first sign-in creates the household and profile (AC-1)", async ({
  page,
  baseURL,
}) => {
  const { API_URL, SECRET_KEY, PUBLISHABLE_KEY } = localStatus();
  const admin = createClient(API_URL, SECRET_KEY);
  const email = `e2e-sign-in-${Date.now()}@example.test`;

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  expect(linkError).toBeNull();

  const anon = createClient(API_URL, PUBLISHABLE_KEY);
  const { data: verified, error: verifyError } = await anon.auth.verifyOtp({
    token_hash: link!.properties!.hashed_token,
    // GoTrue returns verification_type "signup" rather than "magiclink" for an email with no
    // existing user yet - match whatever it actually issued rather than assuming "magiclink".
    type: link!.properties!.verification_type as "signup",
  });
  expect(verifyError).toBeNull();
  const session = verified.session!;
  const userId = verified.user!.id;

  try {
    await page.goto(baseURL!);
    const response = await page.request.post(`${baseURL}/auth/test-session`, {
      data: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      },
    });
    expect(response.ok()).toBe(true);

    const cookies = await page.context().cookies();
    expect(
      cookies.some(
        (c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"),
      ),
    ).toBe(true);

    const { data: household } = await admin
      .from("households")
      .select("id")
      .eq("owner_user_id", userId)
      .single();
    expect(household).not.toBeNull();

    const { data: profile } = await admin
      .from("profiles")
      .select("household_id")
      .eq("user_id", userId)
      .single();
    expect(profile?.household_id).toBe(household!.id);
  } finally {
    await admin.auth.admin.deleteUser(userId);
  }
});
