import { describe, expect, it } from "vitest";
import { refuseCurrencyDeletion } from "@/lib/engine/currencies";

describe("refuseCurrencyDeletion (EN-4)", () => {
  it("refuses deleting the base currency", () => {
    expect(refuseCurrencyDeletion("PHP", 0)).toEqual({
      ok: false,
      reason: "The base currency cannot be deleted.",
    });
  });

  it("refuses deleting a currency still used by an account", () => {
    expect(refuseCurrencyDeletion("USD", 2)).toEqual({
      ok: false,
      reason: "This currency is used by an account.",
    });
  });

  it("allows deleting an unused, non-base currency", () => {
    expect(refuseCurrencyDeletion("JPY", 0)).toBeNull();
  });
});
