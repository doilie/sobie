import { AddPaydayButton } from "@/components/spend/AddPaydayButton";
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
  RolloverSheet,
  type RolloverLineDisplay,
} from "@/components/spend/rollover-sheet";
import { SpendHero, type SpendHeroData } from "@/components/spend/SpendHero";
import { cardStyle } from "@/components/money/styles";
import {
  envelopeAccountBreakdown,
  envelopeBalance,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney, type Money } from "@/lib/engine/money";
import {
  buildSpendingPeriods,
  currentPeriod,
  isEnvelopePending,
  mood,
  perDayAllowance,
  type SpendingPeriod,
} from "@/lib/engine/periods";
import {
  planRollover,
  type SpendableEnvelope as RolloverEnvelope,
} from "@/lib/engine/rollover";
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
    { data: payrolls },
    { data: settings },
    { data: categories },
    { data: allEnvelopes },
  ] = await Promise.all([
    supabase
      .from("envelopes")
      .select(
        "id, name, kind, starts_on, rolls_into_envelope_id, rolls_into_account_id",
      )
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
    supabase.from("payrolls").select("pay_date").order("pay_date"),
    supabase.from("settings").select("low_daily_threshold").maybeSingle(),
    supabase.from("categories").select("id, name").order("name"),
    // A rollover target (rolls_into_envelope_id) can be any envelope, not just a spendable one,
    // so its display name needs this unfiltered lookup rather than the spendable-only query above.
    supabase.from("envelopes").select("id, name"),
  ]);

  const rates = (currencies ?? []).map((c) => ({
    code: c.code,
    rateToBaseMicro: c.rate_to_base_micro,
    decimals: c.decimals,
  }));
  const currencyByCode = new Map((currencies ?? []).map((c) => [c.code, c]));
  const accountById = new Map((accounts ?? []).map((a) => [a.id, a]));
  const envelopeNameById = new Map(
    (allEnvelopes ?? []).map((e) => [e.id, e.name]),
  );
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

  // SP-3/SP-4: rollover targets the period that just ended, offered once today has moved into a
  // new one - periods are built contiguously, so that's simply the entry right before the
  // current one in the same sorted array.
  let rollover: {
    periodId: string;
    periodLabel: string;
    plan: ReturnType<typeof planRollover>;
    lines: RolloverLineDisplay[];
  } | null = null;
  if (heroData) {
    const currentIndex = periods.findIndex(
      (p) => p.start === currentPeriod(periods, today).start,
    );
    const previousPeriod = currentIndex > 0 ? periods[currentIndex - 1] : null;
    if (previousPeriod) {
      const { data: existingRollover } = await supabase
        .from("rollovers")
        .select("id")
        .eq("period_end", previousPeriod.end)
        .maybeSingle();
      if (!existingRollover) {
        const rolloverEnvelopes: RolloverEnvelope[] = (envelopes ?? []).map(
          (e) => ({
            id: e.id,
            rollsIntoEnvelopeId: e.rolls_into_envelope_id,
            rollsIntoAccountId: e.rolls_into_account_id,
            accountBalances: envelopeAccountBreakdown(e.id, ledgerTransactions),
          }),
        );
        const plan = planRollover(previousPeriod, rolloverEnvelopes);
        if (plan.lines.length > 0) {
          rollover = {
            periodId: previousPeriod.end,
            periodLabel: formatPeriodLabel(previousPeriod),
            plan,
            lines: plan.lines.map((line) => {
              const fromEnvelope =
                envelopeNameById.get(line.envelopeId) ?? line.envelopeId;
              const toEnvelope =
                envelopeNameById.get(line.toEnvelopeId) ?? line.toEnvelopeId;
              const fromAccount =
                accountById.get(line.accountId)?.name ?? line.accountId;
              const toAccount =
                accountById.get(line.toAccountId)?.name ?? line.toAccountId;
              return {
                label: `${fromEnvelope} (${fromAccount}) \u2192 ${toEnvelope} (${toAccount})`,
                amountFormatted: formatAnyMoney(line.amount),
              };
            }),
          };
        }
      }
    }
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
      {rollover && (
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <RolloverSheet
            periodId={rollover.periodId}
            periodLabel={rollover.periodLabel}
            plan={rollover.plan}
            lines={rollover.lines}
          />
        </div>
      )}
      <EnvelopeTiles envelopes={tiles} />
      <RecentSpending days={recentDays} />
    </div>
  );
}
