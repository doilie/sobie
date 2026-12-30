import { describe, expect, it } from "vitest";
import type { CurrencyRate } from "@/lib/engine/money";
import {
  accountBalance,
  envelopeAccountBreakdown,
  envelopeBalance,
  moneyTabTotals,
  type Account,
  type EnvelopeRef,
  type Transaction,
} from "@/lib/engine/ledger";

const PHP: CurrencyRate = {
  code: "PHP",
  rateToBaseMicro: 1_000_000,
  decimals: 2,
};
const rates = [PHP];

const emergencyInBdo: Transaction = {
  accountId: "bdo-optimum",
  envelopeId: "emergency",
  amountMinor: 2_500_000,
  currency: "PHP",
};
const emergencyInBpi: Transaction = {
  accountId: "bpi",
  envelopeId: "emergency",
  amountMinor: 4_000_000,
  currency: "PHP",
};

describe("accountBalance (transactions.account_id)", () => {
  it("sums only the transactions for that account", () => {
    const result = accountBalance("bdo-optimum", [
      emergencyInBdo,
      emergencyInBpi,
    ]);
    expect(result).toEqual({ amountMinor: 2_500_000, currency: "PHP" });
  });

  it("is zero for an account with no transactions", () => {
    expect(accountBalance("unused-account", [emergencyInBdo])).toEqual({
      amountMinor: 0,
      currency: "PHP",
    });
  });
});

describe("envelopeBalance (transactions.envelope_id, EN-1)", () => {
  it("sums an envelope's balance across every account, converted to pesos", () => {
    // Emergency: ₱25,000 in BDO Optimum + ₱40,000 in BPI = ₱65,000 (spec EN-1 example)
    const result = envelopeBalance(
      "emergency",
      [emergencyInBdo, emergencyInBpi],
      rates,
    );
    expect(result).toEqual({ amountMinor: 6_500_000, currency: "PHP" });
  });
});

describe("envelopeAccountBreakdown (the envelope/account pair)", () => {
  it("lists one entry per account the envelope holds money in", () => {
    const result = envelopeAccountBreakdown("emergency", [
      emergencyInBdo,
      emergencyInBpi,
    ]);
    expect(result).toEqual(
      expect.arrayContaining([
        {
          accountId: "bdo-optimum",
          amount: { amountMinor: 2_500_000, currency: "PHP" },
        },
        {
          accountId: "bpi",
          amount: { amountMinor: 4_000_000, currency: "PHP" },
        },
      ]),
    );
    expect(result).toHaveLength(2);
  });
});

describe("EN-2: moving money between envelopes in the same account", () => {
  it("leaves the account's total unchanged while each envelope's balance moves", () => {
    const moveOut: Transaction = {
      accountId: "gcash",
      envelopeId: "savings",
      amountMinor: -100_000,
      currency: "PHP",
    };
    const moveIn: Transaction = {
      accountId: "gcash",
      envelopeId: "travel",
      amountMinor: 100_000,
      currency: "PHP",
    };
    expect(accountBalance("gcash", [moveOut, moveIn])).toEqual({
      amountMinor: 0,
      currency: "PHP",
    });
    expect(
      envelopeBalance("savings", [moveOut, moveIn], rates).amountMinor,
    ).toBe(-100_000);
    expect(
      envelopeBalance("travel", [moveOut, moveIn], rates).amountMinor,
    ).toBe(100_000);
  });
});

describe("moneyTabTotals (EN-5)", () => {
  const accounts: Account[] = [
    { id: "bdo-optimum", currency: "PHP", liquidity: "liquid" },
    { id: "bpi", currency: "PHP", liquidity: "long_term" },
  ];
  const envelopes: EnvelopeRef[] = [
    { id: "emergency", groupId: "savings-group" },
  ];

  it("totals accounts by liquidity and envelopes by fund group, in pesos", () => {
    const result = moneyTabTotals(
      accounts,
      envelopes,
      [emergencyInBdo, emergencyInBpi],
      rates,
    );
    expect(result.byLiquidity.liquid).toEqual({
      amountMinor: 2_500_000,
      currency: "PHP",
    });
    expect(result.byLiquidity.long_term).toEqual({
      amountMinor: 4_000_000,
      currency: "PHP",
    });
    expect(result.byFundGroup["savings-group"]).toEqual({
      amountMinor: 6_500_000,
      currency: "PHP",
    });
  });
});
