import { describe, expect, it } from "vitest";
import { isWithinGracePeriod } from "@/lib/auth/delete-grace-period";

// AC-5: a deleted household can still be restored by signing in within 30 days of deletion.
describe("isWithinGracePeriod (AC-5)", () => {
  const now = Date.parse("2026-01-31T00:00:00.000Z");

  it("is not within the grace period when the household was never deleted", () => {
    expect(isWithinGracePeriod({ deletedAt: null, now })).toBe(false);
  });

  it("is within the grace period a day after deletion", () => {
    const deletedAt = new Date(now - 1 * 24 * 60 * 60 * 1000).toISOString();
    expect(isWithinGracePeriod({ deletedAt, now })).toBe(true);
  });

  it("is no longer within the grace period 30 days after deletion", () => {
    const deletedAt = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    expect(isWithinGracePeriod({ deletedAt, now })).toBe(false);
  });
});
