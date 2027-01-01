import { HistoryList, type HistoryEntry } from "@/components/more/history-list";
import {
  RecentSpending,
  type RecentSpendingDay,
} from "@/components/more/recent-spending";
import { formatMoney, type Money } from "@/lib/engine/money";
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

export default async function HistoryPage() {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: transactions },
    { data: envelopes },
    { data: accounts },
    { data: categories },
    { data: currencies },
  ] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, account_id, envelope_id, amount, currency, occurred_at, description, category_id, created_at",
      )
      .order("occurred_at", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("envelopes").select("id, name, kind"),
    supabase.from("accounts").select("id, name"),
    supabase.from("categories").select("id, name"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals"),
  ]);

  const envelopeNameById = new Map(
    (envelopes ?? []).map((e) => [e.id, e.name]),
  );
  const accountNameById = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const categoryNameById = new Map(
    (categories ?? []).map((c) => [c.id, c.name]),
  );
  const currencyByCode = new Map((currencies ?? []).map((c) => [c.code, c]));
  const formatAnyMoney = (amount: Money) => {
    const meta = currencyByCode.get(amount.currency);
    return meta ? formatMoney(amount, meta) : String(amount.amountMinor);
  };

  const entries: HistoryEntry[] = (transactions ?? []).map((row) => {
    const envelopeName = envelopeNameById.get(row.envelope_id) ?? "";
    const accountName = accountNameById.get(row.account_id) ?? "";
    const categoryName = row.category_id
      ? (categoryNameById.get(row.category_id) ?? "")
      : "";
    const secondary = [categoryName, envelopeName, accountName]
      .filter(Boolean)
      .join(" \u00b7 ");
    return {
      id: row.id,
      dateLabel: formatDayLabel(row.occurred_at, today),
      primary: row.description,
      secondary,
      amountFormatted: formatAnyMoney({
        amountMinor: row.amount,
        currency: row.currency,
      }),
      negative: row.amount < 0,
      searchText: [row.description, categoryName, envelopeName, accountName]
        .join(" ")
        .toLowerCase(),
    };
  });

  // T114: folded in from Spend - a compact digest of the most recent spendable-envelope activity,
  // above the full searchable list below it. `transactions` is already newest-first.
  const spendableEnvelopeIds = new Set(
    (envelopes ?? []).filter((e) => e.kind === "spendable").map((e) => e.id),
  );
  const recentRows = (transactions ?? [])
    .filter((t) => spendableEnvelopeIds.has(t.envelope_id))
    .slice(0, 10);
  const recentDays: RecentSpendingDay[] = [];
  for (const row of recentRows) {
    const label = [
      row.description,
      row.category_id ? categoryNameById.get(row.category_id) : undefined,
      accountNameById.get(row.account_id),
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
      <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>History</h1>
      <RecentSpending days={recentDays} />
      <HistoryList entries={entries} />
    </div>
  );
}
