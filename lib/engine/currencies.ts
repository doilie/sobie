import { BASE_CURRENCY } from "@/lib/engine/money";

// EN-4 check: refuses deleting the base currency or one still used by an account. Independent
// of how the caller counted "accounts using this currency" so it's testable without a database.
export function refuseCurrencyDeletion(
  currencyCode: string,
  accountsUsingCurrency: number,
): { ok: false; reason: string } | null {
  if (currencyCode === BASE_CURRENCY) {
    return { ok: false, reason: "The base currency cannot be deleted." };
  }
  if (accountsUsingCurrency > 0) {
    return { ok: false, reason: "This currency is used by an account." };
  }
  return null;
}
