import { AddMoneySheet } from "@/components/money/AddMoneySheet";
import {
  EnvelopesView,
  type EnvelopeGroup,
} from "@/components/money/EnvelopesView";
import { MoneyHero } from "@/components/money/MoneyHero";
import { MoveMoneySheet } from "@/components/money/MoveMoneySheet";
import type { HistoryEntry } from "@/components/more/history-list";
import {
  envelopeBalance,
  moneyTabTotals,
  type Account as LedgerAccount,
  type EnvelopeRef,
  type Liquidity,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney } from "@/lib/engine/money";
import { createClient } from "@/lib/supabase/server";

function formatDayLabel(dateISO: string, todayISO: string): string {
  if (dateISO === todayISO) return "Today";
  const yesterday = new Date(Date.parse(todayISO) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (dateISO === yesterday) return "Yesterday";
  return new Intl.DateTimeFormat("en-PH", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date(dateISO));
}

export default async function EnvelopesPage() {
  const supabase = await createClient();

  const [
    { data: accounts },
    { data: currencies },
    { data: transactions },
    { data: envelopeGroups },
    { data: envelopes },
    { data: categories },
  ] = await Promise.all([
    supabase
      .from("accounts")
      .select("id, name, currency, liquidity")
      .order("name"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals")
      .order("code"),
    supabase
      .from("transactions")
      .select(
        "id, account_id, envelope_id, amount, currency, occurred_at, created_at, description, category_id",
      ),
    supabase.from("envelope_groups").select("id, name, sort").order("sort"),
    supabase.from("envelopes").select("id, group_id, name, kind"),
    supabase.from("categories").select("id, name"),
  ]);

  const rates = (currencies ?? []).map((c) => ({
    code: c.code,
    rateToBaseMicro: c.rate_to_base_micro,
    decimals: c.decimals,
  }));
  const currencyByCode = new Map((currencies ?? []).map((c) => [c.code, c]));
  const accountById = new Map((accounts ?? []).map((a) => [a.id, a]));
  const categoryNameById = new Map(
    (categories ?? []).map((c) => [c.id, c.name]),
  );
  const today = new Date().toISOString().slice(0, 10);

  const ledgerAccounts: LedgerAccount[] = (accounts ?? []).map((a) => ({
    id: a.id,
    currency: a.currency,
    liquidity: a.liquidity as Liquidity,
  }));
  const ledgerTransactions: LedgerTransaction[] = (transactions ?? []).map(
    (t) => ({
      accountId: t.account_id,
      envelopeId: t.envelope_id,
      amountMinor: t.amount,
      currency: t.currency,
    }),
  );
  // Only `fund`-kind envelopes belong here (EN-1); spendable/cc_payment/card_budget envelopes
  // surface on the Spend and Cards screens instead, so they're excluded here so a shared
  // envelope_groups row doesn't pull their balances into this screen's fund totals.
  const fundEnvelopes = (envelopes ?? []).filter((e) => e.kind === "fund");
  const ledgerFundEnvelopes: EnvelopeRef[] = fundEnvelopes.map((e) => ({
    id: e.id,
    groupId: e.group_id ?? "",
  }));

  const { byLiquidity, byFundGroup } = moneyTabTotals(
    ledgerAccounts,
    ledgerFundEnvelopes,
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

  // EN-1: "a summary of the expenses" means money that left the envelope (amount < 0) - money
  // added in isn't an expense, so it's excluded from this list.
  const envelopeRow = (e: (typeof fundEnvelopes)[number]) => {
    const expenses: HistoryEntry[] = (transactions ?? [])
      .filter((t) => t.envelope_id === e.id && t.amount < 0)
      .sort(
        (a, b) =>
          b.occurred_at.localeCompare(a.occurred_at) ||
          b.created_at.localeCompare(a.created_at),
      )
      .map((t) => {
        const account = accountById.get(t.account_id);
        const categoryName = t.category_id
          ? (categoryNameById.get(t.category_id) ?? "")
          : "";
        const meta = currencyByCode.get(t.currency);
        return {
          id: t.id,
          dateLabel: formatDayLabel(t.occurred_at, today),
          primary: t.description,
          secondary: [categoryName, account?.name]
            .filter(Boolean)
            .join(" \u00b7 "),
          amountFormatted: meta
            ? formatMoney({ amountMinor: t.amount, currency: t.currency }, meta)
            : String(t.amount),
          negative: true,
          searchText: [t.description, categoryName, account?.name]
            .filter(Boolean)
            .join(" ")
            .toLowerCase(),
        };
      });
    return {
      id: e.id,
      name: e.name,
      expenses,
      formattedBalance: money(
        envelopeBalance(e.id, ledgerTransactions, rates).amountMinor,
      ),
    };
  };

  // group_id is nullable (set null when its envelope_groups row is deleted), so a fund envelope
  // can outlive its group; bucket those under "Other" rather than dropping them from view.
  const groups: EnvelopeGroup[] = (envelopeGroups ?? [])
    .map((group) => ({
      id: group.id,
      name: group.name,
      formattedTotal: money(byFundGroup[group.id]?.amountMinor ?? 0),
      envelopes: fundEnvelopes
        .filter((e) => e.group_id === group.id)
        .map(envelopeRow),
    }))
    .concat([
      {
        id: "",
        name: "Other",
        formattedTotal: money(byFundGroup[""]?.amountMinor ?? 0),
        envelopes: fundEnvelopes
          .filter((e) => e.group_id === null)
          .map(envelopeRow),
      },
    ])
    .filter((group) => group.envelopes.length > 0);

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
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
        <AddMoneySheet
          envelopes={(envelopes ?? []).map((e) => ({ id: e.id, name: e.name }))}
          accounts={(accounts ?? []).map((a) => ({
            id: a.id,
            name: a.name,
            currency: a.currency,
          }))}
          currencyDecimals={Object.fromEntries(
            (currencies ?? []).map((c) => [c.code, c.decimals]),
          )}
        />
        <MoveMoneySheet
          envelopes={(envelopes ?? []).map((e) => ({ id: e.id, name: e.name }))}
          accounts={(accounts ?? []).map((a) => ({
            id: a.id,
            name: a.name,
            currency: a.currency,
          }))}
          currencyDecimals={Object.fromEntries(
            (currencies ?? []).map((c) => [c.code, c.decimals]),
          )}
        />
      </div>
      <EnvelopesView groups={groups} />
    </div>
  );
}
