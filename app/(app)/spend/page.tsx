import { AddTransactionSheet } from "@/components/spend/add-transaction-sheet";
import {
  EnvelopeTiles,
  type SpendableEnvelopeTile,
} from "@/components/spend/EnvelopeTiles";
import {
  RecentSpending,
  type RecentSpendingDay,
} from "@/components/spend/recent-spending";
import {
  envelopeAccountBreakdown,
  envelopeBalance,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney, type Money } from "@/lib/engine/money";
import { isEnvelopePending } from "@/lib/engine/periods";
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

export default async function SpendPage() {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: envelopes },
    { data: transactions },
    { data: accounts },
    { data: currencies },
    { data: categories },
    { data: allEnvelopes },
  ] = await Promise.all([
    supabase
      .from("envelopes")
      .select("id, name, kind, starts_on")
      .eq("kind", "spendable"),
    supabase
      .from("transactions")
      .select(
        "id, account_id, envelope_id, amount, currency, occurred_at, description, category_id, created_at",
      ),
    supabase.from("accounts").select("id, name, currency"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals"),
    supabase.from("categories").select("id, name").order("name"),
    // Adding money (SP-6/EN-1) can target any envelope, fund included, not only a spendable
    // one, so the add-transaction sheet's "Add money" mode needs this unfiltered lookup.
    supabase.from("envelopes").select("id, name"),
  ]);

  const rates = (currencies ?? []).map((c) => ({
    code: c.code,
    rateToBaseMicro: c.rate_to_base_micro,
    decimals: c.decimals,
  }));
  const currencyByCode = new Map((currencies ?? []).map((c) => [c.code, c]));
  const accountById = new Map((accounts ?? []).map((a) => [a.id, a]));
  const phpMeta = currencyByCode.get("PHP");
  const money = (amountMinor: number) =>
    phpMeta
      ? formatMoney({ amountMinor, currency: "PHP" }, phpMeta)
      : String(amountMinor);
  const formatAnyMoney = (amount: Money) => {
    const meta = currencyByCode.get(amount.currency);
    return meta ? formatMoney(amount, meta) : String(amount.amountMinor);
  };

  const ledgerTransactions: LedgerTransaction[] = (transactions ?? []).map(
    (t) => ({
      accountId: t.account_id,
      envelopeId: t.envelope_id,
      amountMinor: t.amount,
      currency: t.currency,
    }),
  );

  const tiles: SpendableEnvelopeTile[] = [];
  for (const e of envelopes ?? []) {
    const startsOn = e.starts_on ?? undefined;
    const pending = isEnvelopePending({ startsOn }, today);
    const balance = envelopeBalance(e.id, ledgerTransactions, rates);

    const perAccount = envelopeAccountBreakdown(e.id, ledgerTransactions)
      .map(({ accountId, amount }) => {
        const account = accountById.get(accountId);
        const meta = account ? currencyByCode.get(account.currency) : undefined;
        const formatted = meta
          ? formatMoney(amount, meta)
          : String(amount.amountMinor);
        return `${account?.name ?? accountId} ${formatted}`;
      })
      .join(", ");

    tiles.push({
      id: e.id,
      name: e.name,
      formattedBalance: money(balance.amountMinor),
      perAccount,
      pending,
      startsOnLabel: startsOn,
    });
  }

  // Recent spending previews the spendable envelopes' own activity, newest first, capped to a
  // handful of entries - the full, searchable ledger lives on the History screen.
  const categoryNameById = new Map(
    (categories ?? []).map((c) => [c.id, c.name]),
  );
  const spendableEnvelopeIds = new Set((envelopes ?? []).map((e) => e.id));
  const recentRows = (transactions ?? [])
    .filter((t) => spendableEnvelopeIds.has(t.envelope_id))
    .sort((a, b) =>
      a.occurred_at !== b.occurred_at
        ? a.occurred_at < b.occurred_at
          ? 1
          : -1
        : a.created_at < b.created_at
          ? 1
          : -1,
    )
    .slice(0, 10);

  const recentDays: RecentSpendingDay[] = [];
  for (const row of recentRows) {
    const label = [
      row.description,
      row.category_id ? categoryNameById.get(row.category_id) : undefined,
      accountById.get(row.account_id)?.name,
    ]
      .filter(Boolean)
      .join(" \u00b7 ");
    const dateLabel = formatDayLabel(row.occurred_at, today);
    let day = recentDays.find((d) => d.dateLabel === dateLabel);
    if (!day) {
      day = { dateLabel, entries: [] };
      recentDays.push(day);
    }
    day.entries.push({
      id: row.id,
      label,
      amountFormatted: formatAnyMoney({
        amountMinor: row.amount,
        currency: row.currency,
      }),
      negative: row.amount < 0,
    });
  }

  return (
    <div
      style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <AddTransactionSheet
          envelopes={(envelopes ?? []).map((e) => ({ id: e.id, name: e.name }))}
          allEnvelopes={(allEnvelopes ?? []).map((e) => ({
            id: e.id,
            name: e.name,
          }))}
          accounts={(accounts ?? []).map((a) => ({
            id: a.id,
            name: a.name,
            currency: a.currency,
          }))}
          categories={categories ?? []}
          currencyDecimals={Object.fromEntries(
            (currencies ?? []).map((c) => [c.code, c.decimals]),
          )}
        />
      </div>
      <EnvelopeTiles envelopes={tiles} />
      <RecentSpending days={recentDays} />
    </div>
  );
}
