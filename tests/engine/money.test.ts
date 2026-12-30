import { describe, expect, it } from "vitest";
import {
  add,
  convert,
  CurrencyMismatchError,
  formatMoney,
  subtract,
  type CurrencyRate,
} from "@/lib/engine/money";

const PHP: CurrencyRate = {
  code: "PHP",
  rateToBaseMicro: 1_000_000,
  decimals: 2,
};
const JPY: CurrencyRate = {
  code: "JPY",
  rateToBaseMicro: 390_000,
  decimals: 0,
};
const KWD3: CurrencyRate = {
  code: "KWD3",
  rateToBaseMicro: 182_000_000,
  decimals: 3,
};

describe("convert (I, EN-3)", () => {
  it("is a no-op converting a currency to itself", () => {
    const result = convert({ amountMinor: 468_000, currency: "PHP" }, "PHP", [
      PHP,
    ]);
    expect(result).toEqual({ amountMinor: 468_000, currency: "PHP" });
  });

  it("converts ¥12,000 at ₱0.39/¥1 to ₱4,680.00 (spec EN-3 example)", () => {
    const result = convert({ amountMinor: 12_000, currency: "JPY" }, "PHP", [
      JPY,
      PHP,
    ]);
    expect(result).toEqual({ amountMinor: 468_000, currency: "PHP" });
  });

  it("rounds a positive half-centavo up, away from zero", () => {
    const halfCentavoRate: CurrencyRate = {
      code: "JPY",
      rateToBaseMicro: 5_000,
      decimals: 0,
    };
    const result = convert({ amountMinor: 1, currency: "JPY" }, "PHP", [
      halfCentavoRate,
      PHP,
    ]);
    expect(result.amountMinor).toBe(1);
  });

  it("rounds a negative half-centavo down, away from zero", () => {
    const halfCentavoRate: CurrencyRate = {
      code: "JPY",
      rateToBaseMicro: 5_000,
      decimals: 0,
    };
    const result = convert({ amountMinor: -1, currency: "JPY" }, "PHP", [
      halfCentavoRate,
      PHP,
    ]);
    expect(result.amountMinor).toBe(-1);
  });

  it("supports a 0-to-3 decimals range, not just 2", () => {
    // 1 KWD3 = ₱182 (rateToBaseMicro: 182_000_000). ₱4,680.00 / 182 = 25.7142857... KWD3 -> 25.714 (half-up).
    const result = convert({ amountMinor: 468_000, currency: "PHP" }, "KWD3", [
      PHP,
      KWD3,
    ]);
    expect(result).toEqual({ amountMinor: 25_714, currency: "KWD3" });
  });
});

describe("add / subtract (I)", () => {
  it("adds two amounts in the same currency", () => {
    expect(
      add(
        { amountMinor: 100, currency: "PHP" },
        { amountMinor: 50, currency: "PHP" },
      ),
    ).toEqual({
      amountMinor: 150,
      currency: "PHP",
    });
  });

  it("subtracts two amounts in the same currency", () => {
    expect(
      subtract(
        { amountMinor: 100, currency: "PHP" },
        { amountMinor: 30, currency: "PHP" },
      ),
    ).toEqual({ amountMinor: 70, currency: "PHP" });
  });

  it("throws CurrencyMismatchError when currencies differ", () => {
    expect(() =>
      add(
        { amountMinor: 100, currency: "PHP" },
        { amountMinor: 50, currency: "JPY" },
      ),
    ).toThrow(CurrencyMismatchError);
  });
});

describe("formatMoney (I, EN-3)", () => {
  it("formats a positive amount with the currency symbol", () => {
    expect(
      formatMoney(
        { amountMinor: 468_000, currency: "PHP" },
        { code: "PHP", symbol: "₱", decimals: 2 },
      ),
    ).toBe("₱4,680.00");
  });

  it("formats a negative amount with a leading minus before the symbol", () => {
    expect(
      formatMoney(
        { amountMinor: -50_000, currency: "PHP" },
        { code: "PHP", symbol: "₱", decimals: 2 },
      ),
    ).toBe("−₱500.00");
  });

  it("formats a 0-decimal currency with no fraction digits", () => {
    expect(
      formatMoney(
        { amountMinor: 12_000, currency: "JPY" },
        { code: "JPY", symbol: "¥", decimals: 0 },
      ),
    ).toBe("¥12,000");
  });

  it("formats a 3-decimal currency with three fraction digits", () => {
    expect(
      formatMoney(
        { amountMinor: 1_234, currency: "KWD3" },
        { code: "KWD3", symbol: "KD", decimals: 3 },
      ),
    ).toBe("KD1.234");
  });
});
