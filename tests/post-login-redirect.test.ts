import { describe, expect, it } from "vitest";
import { decidePostLoginRedirect } from "@/lib/auth/post-login-redirect";

// AC-1: a brand-new household (no banks yet) lands on the setup guide; everyone else lands on
// Spend, spec.md's "home screen" for US2 - not Money, which the route redirected to before
// Spend existed and was never updated once it did.
describe("decidePostLoginRedirect (AC-1)", () => {
  it("sends a household with no banks to the setup guide", () => {
    expect(decidePostLoginRedirect({ bankCount: 0 })).toBe("/more/setup");
  });

  it("sends a household with at least one bank to Spend", () => {
    expect(decidePostLoginRedirect({ bankCount: 1 })).toBe("/spend");
  });
});
