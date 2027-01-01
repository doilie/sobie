import { describe, expect, it } from "vitest";
import { decidePostLoginRedirect } from "@/lib/auth/post-login-redirect";

// AC-1: a brand-new household (no banks yet) lands on the setup guide; everyone else lands on
// Envelopes, spec.md's "home screen" for US2 (Spend's old role, until T114 retired that tab).
describe("decidePostLoginRedirect (AC-1)", () => {
  it("sends a household with no banks to the setup guide", () => {
    expect(decidePostLoginRedirect({ bankCount: 0 })).toBe("/more/setup");
  });

  it("sends a household with at least one bank to Envelopes", () => {
    expect(decidePostLoginRedirect({ bankCount: 1 })).toBe("/envelopes");
  });
});
