import { AddExpenseSheet } from "@/components/money/AddExpenseSheet";
import { AddMoneySheet } from "@/components/money/AddMoneySheet";
import {
  EnvelopesView,
  type EnvelopeGroup,
} from "@/components/money/EnvelopesView";
import { MoneyHero } from "@/components/money/MoneyHero";
import { MoveMoneySheet } from "@/components/money/MoveMoneySheet";
import { cardStyle } from "@/components/money/styles";
import type { HistoryEntry } from "@/components/more/history-list";
import { AddPaydayButton } from "@/components/spend/AddPaydayButton";
import { SpendHero, type SpendHeroData } from "@/components/spend/SpendHero";
import { pendingFutureSpendableBalances } from "@/lib/engine/future-spendable";
import {
  envelopeAccountBreakdown,
  envelopeBalance,
  moneyTabTotals,
  type Account as LedgerAccount,
  type EnvelopeRef,
  type Liquidity,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney } from "@/lib/engine/money";
import {
  buildSpendingPeriods,
  currentPeriod,
  isEnvelopePending,
  mood,
  perDayAllowance,
  projectedAllowance,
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
  return `${fmt.format(new Date(period.start))} \u2013 ${fmt.format(new Date(period.end))}`;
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

export default async function EnvelopesPage() {
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: accounts },
    { data: currencies },
    { data: transactions },
    { data: envelopeGroups },
    { data: envelopes },
    { data: categories },
    { data: payrolls },
    { data: settings },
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
        "id, account_id, envelope_id, amount, currency, occurred_at, created_at, description, category_id, kind, release_on",
      ),
    supabase.from("envelope_groups").select("id, name, sort").order("sort"),
    supabase.from("envelopes").select("id, group_id, name, kind, starts_on"),
    supabase.from("categories").select("id, name"),
    supabase
      .from("payrolls")
      .select("id, pay_date, moved_at")
      .order("pay_date"),
    supabase.from("settings").select("low_daily_threshold").maybeSingle(),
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
  // Only `fund`-kind envelopes belong in the fund groups below (EN-1); cc_payment/card_budget
  // envelopes still surface on the Cards screen instead, so they're excluded here so a shared
  // envelope_groups row doesn't pull their balances into this screen's fund totals. T110 adds
  // `spendable`-kind envelopes as their own read-only section further down.
  const fundEnvelopes = (envelopes ?? []).filter((e) => e.kind === "fund");
  const spendableEnvelopes = (envelopes ?? []).filter(
    (e) => e.kind === "spendable",
  );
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

  // T105: a tapped envelope's pop-up shows every transaction, not just money that left it -
  // broadened from T102's expenses-only list per a staging test-plan note.
  const envelopeRow = (e: (typeof fundEnvelopes)[number]) => {
    const envelopeTransactions: HistoryEntry[] = (transactions ?? [])
      .filter((t) => t.envelope_id === e.id)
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
          negative: t.amount < 0,
          searchText: [t.description, categoryName, account?.name]
            .filter(Boolean)
            .join(" ")
            .toLowerCase(),
        };
      });
    // The per-account breakdown a fund envelope's subtext used to show (pre-T102) returns in a
    // clickable table (T105), so each account's own-currency balance can be tapped straight into
    // an add-money/add-expense sheet for that specific envelope+account.
    const accountBreakdown = envelopeAccountBreakdown(e.id, ledgerTransactions)
      .map(({ accountId, amount }) => {
        const account = accountById.get(accountId);
        const meta = currencyByCode.get(amount.currency);
        return {
          accountId,
          accountName: account?.name ?? "",
          currency: amount.currency,
          formattedBalance: meta
            ? formatMoney(amount, meta)
            : String(amount.amountMinor),
        };
      })
      .sort((a, b) => a.accountName.localeCompare(b.accountName));
    return {
      id: e.id,
      name: e.name,
      transactions: envelopeTransactions,
      accounts: accountBreakdown,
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

  // T110: spendable envelopes show read-only here (same row shape as a fund envelope, reusing
  // envelopeRow) - adding money or logging an expense against one still goes through this
  // screen's envelope-agnostic Add money/Add expense buttons above, not a per-row action.
  const spendableRows = spendableEnvelopes.map(envelopeRow);
  const spendableTotalMinor = spendableEnvelopes.reduce(
    (sum, e) =>
      sum + envelopeBalance(e.id, ledgerTransactions, rates).amountMinor,
    0,
  );

  // T111: the per-day spendable forecast moved here from Spend - same calculation, now driven
  // off this screen's own spendable-envelope/payroll/settings data. T116 put it below the
  // liquidity hero instead of above.
  const balancesForAllowance = spendableEnvelopes.map((e) => ({
    balance: envelopeBalance(e.id, ledgerTransactions, rates),
    pending: isEnvelopePending({ startsOn: e.starts_on ?? undefined }, today),
  }));
  const periods = buildSpendingPeriods(
    (payrolls ?? []).map((p) => ({ date: p.pay_date })),
    today,
  );

  // FS-3: every future_spendable envelope's not-yet-released, release_on-dated balance feeds the
  // next period's projection below - fills come from payroll_fill transactions this envelope
  // kind gets stamped with (T121), netted against what's already been manually released (FS-2),
  // oldest planned release first (lib/engine/future-spendable.ts's pendingFutureSpendableBalances).
  const futureSpendableEnvelopeIds = new Set(
    (envelopes ?? [])
      .filter((e) => e.kind === "future_spendable")
      .map((e) => e.id),
  );
  const fsFills = (transactions ?? [])
    .filter(
      (t) =>
        t.kind === "payroll_fill" &&
        t.release_on !== null &&
        futureSpendableEnvelopeIds.has(t.envelope_id ?? ""),
    )
    .map((t) => ({
      envelopeId: t.envelope_id as string,
      releaseOn: t.release_on as string,
      amount: { amountMinor: t.amount, currency: t.currency },
    }));
  const releasedByEnvelope = new Map<string, number>();
  for (const t of transactions ?? []) {
    if (
      t.kind === "future_spendable_release" &&
      t.amount < 0 &&
      futureSpendableEnvelopeIds.has(t.envelope_id ?? "")
    ) {
      const envelopeId = t.envelope_id as string;
      releasedByEnvelope.set(
        envelopeId,
        (releasedByEnvelope.get(envelopeId) ?? 0) - t.amount,
      );
    }
  }
  const fsReleased = Array.from(
    releasedByEnvelope,
    ([envelopeId, amountMinor]) => ({
      envelopeId,
      amount: { amountMinor, currency: "PHP" },
    }),
  );
  const pendingReleases = pendingFutureSpendableBalances(fsFills, fsReleased);

  let heroData: SpendHeroData | null = null;
  try {
    const period = currentPeriod(periods, today);
    const perDay = perDayAllowance(balancesForAllowance, period, today);
    const threshold = {
      amountMinor: settings?.low_daily_threshold ?? 0,
      currency: "PHP",
    };

    let nextPeriodData: SpendHeroData["nextPeriod"] = null;
    const periodIndex = periods.findIndex(
      (p) => p.start === period.start && p.end === period.end,
    );
    const nextPeriod = periods[periodIndex + 1];
    if (nextPeriod) {
      const baselineTotal = balancesForAllowance
        .filter((b) => !b.pending)
        .reduce((sum, b) => sum + b.balance.amountMinor, 0);

      // FS-3: "net of amounts already earmarked in that period's own not-yet-moved payroll
      // budget" - if the payroll starting this period hasn't moved to actual yet, its whole
      // budgeted total (every item, across every section) is still just a plan, not settled
      // money, so it's subtracted back out of the projection until it actually moves.
      const nextPayroll = (payrolls ?? []).find(
        (p) => p.pay_date === nextPeriod.start,
      );
      let notYetMovedBudgetMinor = 0;
      if (nextPayroll && !nextPayroll.moved_at) {
        const { data: sections } = await supabase
          .from("budget_sections")
          .select("id")
          .eq("payroll_id", nextPayroll.id);
        const sectionIds = (sections ?? []).map((s) => s.id);
        if (sectionIds.length > 0) {
          const { data: items } = await supabase
            .from("budget_items")
            .select("amount")
            .in("section_id", sectionIds);
          notYetMovedBudgetMinor = (items ?? []).reduce(
            (sum, i) => sum + i.amount,
            0,
          );
        }
      }

      const projected = projectedAllowance(
        nextPeriod,
        { amountMinor: baselineTotal, currency: "PHP" },
        pendingReleases,
        { amountMinor: notYetMovedBudgetMinor, currency: "PHP" },
      );
      nextPeriodData = {
        perDayFormatted: money(projected.amountMinor),
        periodLabel: formatPeriodLabel(nextPeriod),
      };
    }

    heroData = {
      mood: mood(perDay, threshold),
      perDayFormatted: money(perDay.amountMinor),
      periodLabel: formatPeriodLabel(period),
      daysElapsed: daysBetweenISO(period.start, today),
      daysTotal: daysBetweenISO(period.start, period.end) + 1,
      nextPeriod: nextPeriodData,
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
      <MoneyHero totals={totals} total={total} />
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
        <AddExpenseSheet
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
      <EnvelopesView
        groups={groups}
        spendableEnvelopes={spendableRows}
        spendableTotal={money(spendableTotalMinor)}
        accounts={(accounts ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          currency: a.currency,
        }))}
        allEnvelopes={(envelopes ?? []).map((e) => ({
          id: e.id,
          name: e.name,
        }))}
        currencyDecimals={Object.fromEntries(
          (currencies ?? []).map((c) => [c.code, c.decimals]),
        )}
      />
    </div>
  );
}
