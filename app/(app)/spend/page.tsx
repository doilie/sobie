import { AddPaydayButton } from "@/components/spend/AddPaydayButton";
import { AddTransactionSheet } from "@/components/spend/add-transaction-sheet";
import {
  EnvelopeTiles,
  type SpendableEnvelopeTile,
} from "@/components/spend/EnvelopeTiles";
import { SpendHero, type SpendHeroData } from "@/components/spend/SpendHero";
import { cardStyle } from "@/components/money/styles";
import {
  envelopeAccountBreakdown,
  envelopeBalance,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney } from "@/lib/engine/money";
import {
  buildSpendingPeriods,
  currentPeriod,
  isEnvelopePending,
  mood,
  perDayAllowance,
  type SpendingPeriod,
} from "@/lib/engine/periods";
import { createClient } from "@/lib/supabase/server";

function daysBetweenISO(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(toISO) - Date.parse(fromISO)) / 86_400_000);
}

function formatPeriodLabel(period: SpendingPeriod): string {
  const fmt = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
  });
  return `${fmt.format(new Date(period.start))} – ${fmt.format(new Date(period.end))}`;
}

export default async function SpendPage() {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: envelopes },
    { data: transactions },
    { data: accounts },
    { data: currencies },
    { data: payrolls },
    { data: settings },
    { data: categories },
  ] = await Promise.all([
    supabase
      .from("envelopes")
      .select("id, name, kind, starts_on")
      .eq("kind", "spendable"),
    supabase
      .from("transactions")
      .select("account_id, envelope_id, amount, currency"),
    supabase.from("accounts").select("id, name, currency"),
    supabase
      .from("currencies")
      .select("code, symbol, rate_to_base_micro, decimals"),
    supabase.from("payrolls").select("pay_date").order("pay_date"),
    supabase.from("settings").select("low_daily_threshold").maybeSingle(),
    supabase.from("categories").select("id, name").order("name"),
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

  const ledgerTransactions: LedgerTransaction[] = (transactions ?? []).map(
    (t) => ({
      accountId: t.account_id,
      envelopeId: t.envelope_id,
      amountMinor: t.amount,
      currency: t.currency,
    }),
  );

  const tiles: SpendableEnvelopeTile[] = [];
  const balancesForAllowance: {
    balance: ReturnType<typeof envelopeBalance>;
    pending: boolean;
  }[] = [];
  for (const e of envelopes ?? []) {
    const startsOn = e.starts_on ?? undefined;
    const pending = isEnvelopePending({ startsOn }, today);
    const balance = envelopeBalance(e.id, ledgerTransactions, rates);
    balancesForAllowance.push({ balance, pending });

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

  const periods = buildSpendingPeriods(
    (payrolls ?? []).map((p) => ({ date: p.pay_date })),
    today,
  );

  let heroData: SpendHeroData | null = null;
  try {
    const period = currentPeriod(periods, today);
    const perDay = perDayAllowance(balancesForAllowance, period, today);
    const threshold = {
      amountMinor: settings?.low_daily_threshold ?? 0,
      currency: "PHP",
    };
    heroData = {
      mood: mood(perDay, threshold),
      perDayFormatted: money(perDay.amountMinor),
      periodLabel: formatPeriodLabel(period),
      daysElapsed: daysBetweenISO(period.start, today),
      daysTotal: daysBetweenISO(period.start, period.end) + 1,
    };
  } catch {
    heroData = null;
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
      {heroData ? (
        <SpendHero data={heroData} />
      ) : (
        <div
          style={{
            ...cardStyle,
            padding: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <p style={{ margin: 0, color: "#5B6661" }}>
            Add your next payday to see today&rsquo;s spendable allowance.
          </p>
          <AddPaydayButton />
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <AddTransactionSheet
          envelopes={(envelopes ?? []).map((e) => ({ id: e.id, name: e.name }))}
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
    </div>
  );
}
