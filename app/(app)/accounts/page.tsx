import { AccountsView, type BankGroup } from "@/components/money/AccountsView";
import { MoneyHero } from "@/components/money/MoneyHero";
import {
  accountBalance,
  moneyTabTotals,
  type Account as LedgerAccount,
  type Liquidity,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney } from "@/lib/engine/money";
import { createClient } from "@/lib/supabase/server";

export default async function AccountsPage() {
  const supabase = await createClient();

  const [
    { data: banks },
    { data: accounts },
    { data: currencies },
    { data: transactions },
  ] = await Promise.all([
    supabase.from("banks").select("id, name").order("name"),
    supabase
      .from("accounts")
      .select("id, name, bank_id, currency, liquidity")
      .order("name"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals")
      .order("code"),
    supabase.from("transactions").select("account_id, amount, currency"),
  ]);

  const rates = (currencies ?? []).map((c) => ({
    code: c.code,
    rateToBaseMicro: c.rate_to_base_micro,
    decimals: c.decimals,
  }));
  const currencyByCode = new Map((currencies ?? []).map((c) => [c.code, c]));

  const ledgerAccounts: LedgerAccount[] = (accounts ?? []).map((a) => ({
    id: a.id,
    currency: a.currency,
    liquidity: a.liquidity as Liquidity,
  }));
  const ledgerTransactions: LedgerTransaction[] = (transactions ?? []).map(
    (t) => ({
      accountId: t.account_id,
      envelopeId: "",
      amountMinor: t.amount,
      currency: t.currency,
    }),
  );

  const { byLiquidity } = moneyTabTotals(
    ledgerAccounts,
    [],
    ledgerTransactions,
    rates,
  );

  const phpMeta = currencyByCode.get("PHP");
  const money = (amountMinor: number) =>
    phpMeta
      ? formatMoney({ amountMinor, currency: "PHP" }, phpMeta)
      : String(amountMinor);

  const totals = {
    liquid: money(byLiquidity.liquid.amountMinor),
    long_term: money(byLiquidity.long_term.amountMinor),
    invested: money(byLiquidity.invested.amountMinor),
  };
  const total = money(
    byLiquidity.liquid.amountMinor +
      byLiquidity.long_term.amountMinor +
      byLiquidity.invested.amountMinor,
  );

  const bankGroups: BankGroup[] = (banks ?? [])
    .map((bank) => ({
      id: bank.id,
      name: bank.name,
      accounts: (accounts ?? [])
        .filter((a) => a.bank_id === bank.id)
        .map((a) => {
          const balance = accountBalance(a.id, ledgerTransactions);
          const meta = currencyByCode.get(a.currency);
          return {
            id: a.id,
            name: a.name,
            liquidity: a.liquidity as Liquidity,
            balanceMinor: balance.amountMinor,
            formattedBalance: meta
              ? formatMoney(balance, meta)
              : String(balance.amountMinor),
          };
        })
        .filter((a) => a.balanceMinor !== 0),
    }))
    .filter((group) => group.accounts.length > 0);

  return (
    <div
      style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      <MoneyHero totals={totals} total={total} />
      <AccountsView
        bankGroups={bankGroups}
        banks={(banks ?? []).map((b) => ({ id: b.id, name: b.name }))}
        currencies={(currencies ?? []).map((c) => c.code)}
      />
    </div>
  );
}
