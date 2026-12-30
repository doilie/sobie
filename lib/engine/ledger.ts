import {
  add,
  convert,
  type CurrencyRate,
  type Money,
} from "@/lib/engine/money";

export type Transaction = {
  accountId: string;
  envelopeId: string;
  amountMinor: number;
  currency: string;
};

export type Liquidity = "liquid" | "long_term" | "invested";

export type Account = { id: string; currency: string; liquidity: Liquidity };

// data-model.md's envelopes table carries more fields; moneyTabTotals only needs the group link.
export type EnvelopeRef = { id: string; groupId: string };

const BASE_CURRENCY = "PHP";

export function accountBalance(
  accountId: string,
  transactions: Transaction[],
): Money {
  const matching = transactions.filter((t) => t.accountId === accountId);
  const currency = matching[0]?.currency ?? BASE_CURRENCY;
  return matching.reduce(
    (total, t) => add(total, { amountMinor: t.amountMinor, currency }),
    { amountMinor: 0, currency },
  );
}

function perAccountBalances(
  envelopeId: string,
  transactions: Transaction[],
): Map<string, Money> {
  const byAccount = new Map<string, Money>();
  for (const t of transactions) {
    if (t.envelopeId !== envelopeId) continue;
    const running = byAccount.get(t.accountId) ?? {
      amountMinor: 0,
      currency: t.currency,
    };
    byAccount.set(
      t.accountId,
      add(running, { amountMinor: t.amountMinor, currency: t.currency }),
    );
  }
  return byAccount;
}

export function envelopeBalance(
  envelopeId: string,
  transactions: Transaction[],
  rates: CurrencyRate[],
): Money {
  let total: Money = { amountMinor: 0, currency: BASE_CURRENCY };
  for (const amount of perAccountBalances(envelopeId, transactions).values()) {
    total = add(total, convert(amount, BASE_CURRENCY, rates));
  }
  return total;
}

export function envelopeAccountBreakdown(
  envelopeId: string,
  transactions: Transaction[],
): { accountId: string; amount: Money }[] {
  return Array.from(
    perAccountBalances(envelopeId, transactions),
    ([accountId, amount]) => ({
      accountId,
      amount,
    }),
  );
}

export function moneyTabTotals(
  accounts: Account[],
  envelopes: EnvelopeRef[],
  transactions: Transaction[],
  rates: CurrencyRate[],
): {
  byLiquidity: Record<Liquidity, Money>;
  byFundGroup: Record<string, Money>;
} {
  const byLiquidity: Record<Liquidity, Money> = {
    liquid: { amountMinor: 0, currency: BASE_CURRENCY },
    long_term: { amountMinor: 0, currency: BASE_CURRENCY },
    invested: { amountMinor: 0, currency: BASE_CURRENCY },
  };
  for (const account of accounts) {
    const inPhp = convert(
      accountBalance(account.id, transactions),
      BASE_CURRENCY,
      rates,
    );
    byLiquidity[account.liquidity] = add(byLiquidity[account.liquidity], inPhp);
  }

  const byFundGroup: Record<string, Money> = {};
  for (const envelope of envelopes) {
    const balance = envelopeBalance(envelope.id, transactions, rates);
    byFundGroup[envelope.groupId] = add(
      byFundGroup[envelope.groupId] ?? {
        amountMinor: 0,
        currency: BASE_CURRENCY,
      },
      balance,
    );
  }

  return { byLiquidity, byFundGroup };
}
