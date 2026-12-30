// Money as whole minor units (constitution I). No floating-point arithmetic on amounts.

export const BASE_CURRENCY = "PHP";

export type Money = { amountMinor: number; currency: string };

export type CurrencyRate = {
  code: string;
  rateToBaseMicro: number;
  decimals: number;
};

export type CurrencyMeta = { code: string; symbol: string; decimals: number };

export class CurrencyMismatchError extends Error {
  constructor(a: string, b: string) {
    super(`Cannot combine ${a} with ${b}`);
    this.name = "CurrencyMismatchError";
  }
}

function rateFor(code: string, rates: CurrencyRate[]): CurrencyRate {
  const rate = rates.find((r) => r.code === code);
  if (!rate) throw new Error(`No rate for currency ${code}`);
  return rate;
}

// Half-up, away from zero: the sign matching convention for money (constitution I).
export function roundHalfUp(value: number): number {
  return value < 0 ? -Math.round(-value) : Math.round(value);
}

export function convert(
  amount: Money,
  toCurrency: string,
  rates: CurrencyRate[],
): Money {
  if (amount.currency === toCurrency) return amount;
  const from = rateFor(amount.currency, rates);
  const to = rateFor(toCurrency, rates);
  const scaled =
    (amount.amountMinor * from.rateToBaseMicro * 10 ** to.decimals) /
    (to.rateToBaseMicro * 10 ** from.decimals);
  return { amountMinor: roundHalfUp(scaled), currency: toCurrency };
}

function requireSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency)
    throw new CurrencyMismatchError(a.currency, b.currency);
}

export function add(a: Money, b: Money): Money {
  requireSameCurrency(a, b);
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function subtract(a: Money, b: Money): Money {
  requireSameCurrency(a, b);
  return { amountMinor: a.amountMinor - b.amountMinor, currency: a.currency };
}

export function formatMoney(
  amount: Money,
  currency: CurrencyMeta,
  locale = "en-PH",
): string {
  const negative = amount.amountMinor < 0;
  const major = Math.abs(amount.amountMinor) / 10 ** currency.decimals;
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: currency.decimals,
    maximumFractionDigits: currency.decimals,
    useGrouping: true,
  }).format(major);
  return `${negative ? "−" : ""}${currency.symbol}${formatted}`;
}
