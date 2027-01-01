import { AddPaydayButton } from "@/components/spend/AddPaydayButton";
import {
  BudgetBoard,
  type BudgetItemRow,
  type BudgetSectionRow,
  type FutureSpendableEnvelopeRow,
  type IncomeLineRow,
  type PayrollOption,
  type TransferRow,
} from "@/components/budget/BudgetBoard";
import {
  RolloverSheet,
  type RolloverLineDisplay,
} from "@/components/spend/rollover-sheet";
import {
  envelopeAccountBreakdown,
  type Transaction as LedgerTransaction,
} from "@/lib/engine/ledger";
import { formatMoney, type Money } from "@/lib/engine/money";
import { leftover, type BudgetItem } from "@/lib/engine/payroll";
import {
  buildSpendingPeriods,
  currentPeriod,
  type SpendingPeriod,
} from "@/lib/engine/periods";
import {
  planRollover,
  type SpendableEnvelope as RolloverEnvelope,
} from "@/lib/engine/rollover";
import { createClient } from "@/lib/supabase/server";

function formatPeriodLabel(period: SpendingPeriod): string {
  const fmt = new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
  });
  return `${fmt.format(new Date(period.start))} \u2013 ${fmt.format(new Date(period.end))}`;
}

export default async function BudgetPage({
  searchParams,
}: {
  searchParams: Promise<{ payroll?: string }>;
}) {
  const { payroll: payrollParam } = await searchParams;
  const supabase = await createClient();

  const { data: payrolls } = await supabase
    .from("payrolls")
    .select("id, pay_date, moved_at, leftover_envelope_id")
    .order("pay_date", { ascending: false });

  if (!payrolls || payrolls.length === 0) {
    return (
      <div
        style={{
          padding: "24px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <h1
          style={{
            fontFamily: "'Fredoka', Inter, sans-serif",
            fontSize: "24px",
            margin: 0,
          }}
        >
          Budget
        </h1>
        <p style={{ color: "#5B6661" }}>Add a payday to start budgeting it.</p>
        <AddPaydayButton />
      </div>
    );
  }

  const selectedPayroll =
    payrolls.find((p) => p.id === payrollParam) ??
    payrolls.find((p) => p.moved_at === null) ??
    payrolls[0];

  const today = new Date().toISOString().slice(0, 10);

  const [
    { data: sections },
    { data: income },
    { data: accounts },
    { data: envelopes },
    { data: currencies },
    { data: transfers },
    { data: transactions },
  ] = await Promise.all([
    supabase
      .from("budget_sections")
      .select("id, name, color, sort")
      .eq("payroll_id", selectedPayroll.id)
      .order("sort"),
    supabase
      .from("payroll_income")
      .select("id, name, amount, account_id")
      .eq("payroll_id", selectedPayroll.id)
      .order("created_at"),
    supabase.from("accounts").select("id, name, currency"),
    supabase
      .from("envelopes")
      .select(
        "id, name, kind, rolls_into_envelope_id, rolls_into_account_id, release_target_envelope_id, release_offset_days",
      ),
    supabase.from("currencies").select("code, symbol, decimals"),
    supabase
      .from("transfers")
      .select("id, from_account_id, to_account_id, amount, done_at")
      .eq("payroll_id", selectedPayroll.id),
    supabase
      .from("transactions")
      .select("account_id, envelope_id, amount, currency"),
  ]);

  const sectionIds = (sections ?? []).map((s) => s.id);
  const { data: items } =
    sectionIds.length > 0
      ? await supabase
          .from("budget_items")
          .select(
            "id, section_id, name, amount, target_kind, target_envelope_id, account_id, sort",
          )
          .in("section_id", sectionIds)
          .order("sort")
      : { data: [] };

  const phpMeta = (currencies ?? []).find((c) => c.code === "PHP");
  const currency = phpMeta?.code ?? "PHP";

  const budgetItems: BudgetItem[] = (items ?? []).map((i) => ({
    id: i.id,
    amount: { amountMinor: i.amount, currency },
    targetKind: i.target_kind,
    targetEnvelopeId: i.target_envelope_id,
    accountId: i.account_id,
  }));
  const incomeAmounts = (income ?? []).map((i) => ({
    amountMinor: i.amount,
    currency,
  }));
  const leftoverAmount = leftover(incomeAmounts, budgetItems);

  const payrollOptions: PayrollOption[] = payrolls.map((p) => ({
    id: p.id,
    payDate: p.pay_date,
    moved: p.moved_at !== null,
  }));
  const sectionRows: BudgetSectionRow[] = (sections ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    color: s.color,
    items: (items ?? [])
      .filter((i) => i.section_id === s.id)
      .map((i): BudgetItemRow => ({
        id: i.id,
        name: i.name,
        amountMinor: i.amount,
        targetKind: i.target_kind,
        targetEnvelopeId: i.target_envelope_id,
        accountId: i.account_id,
      })),
  }));
  const incomeRows: IncomeLineRow[] = (income ?? []).map((i) => ({
    id: i.id,
    name: i.name,
    amountMinor: i.amount,
    accountId: i.account_id,
  }));
  const accountNameById = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const transferRows: TransferRow[] = (transfers ?? []).map((t) => ({
    id: t.id,
    fromAccountName:
      accountNameById.get(t.from_account_id) ?? t.from_account_id,
    toAccountName: accountNameById.get(t.to_account_id) ?? t.to_account_id,
    amountMinor: t.amount,
    done: t.done_at !== null,
  }));

  // T113: the rollover action moved here from Spend, alongside the payday management it was
  // already grouped with on this screen - same planRollover/RolloverSheet logic, just ported.
  const envelopeNameById = new Map(
    (envelopes ?? []).map((e) => [e.id, e.name]),
  );
  const formatAnyMoney = (amount: Money) => {
    const meta = (currencies ?? []).find((c) => c.code === amount.currency);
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
  // FS-1/FS-2: this screen, not Envelopes, is where a Future Spendable envelope's balance and
  // Release action live - same as card_budget envelopes surface on Cards, not Envelopes.
  const futureSpendableEnvelopes: FutureSpendableEnvelopeRow[] = (
    envelopes ?? []
  )
    .filter((e) => e.kind === "future_spendable")
    .map((e) => {
      const balances = envelopeAccountBreakdown(e.id, ledgerTransactions)
        .filter((b) => b.amount.amountMinor > 0)
        .map((b) => ({
          accountId: b.accountId,
          accountName: accountNameById.get(b.accountId) ?? b.accountId,
          amountMinor: b.amount.amountMinor,
        }));
      return {
        id: e.id,
        name: e.name,
        totalMinor: balances.reduce((sum, b) => sum + b.amountMinor, 0),
        balances,
      };
    });
  const periods = buildSpendingPeriods(
    payrolls.map((p) => ({ date: p.pay_date })),
    today,
  );
  let rollover: {
    periodId: string;
    periodLabel: string;
    plan: ReturnType<typeof planRollover>;
    lines: RolloverLineDisplay[];
  } | null = null;
  try {
    const period = currentPeriod(periods, today);
    const currentIndex = periods.findIndex((p) => p.start === period.start);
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
                accountNameById.get(line.accountId) ?? line.accountId;
              const toAccount =
                accountNameById.get(line.toAccountId) ?? line.toAccountId;
              return {
                label: `${fromEnvelope} (${fromAccount}) \u2192 ${toEnvelope} (${toAccount})`,
                amountFormatted: formatAnyMoney(line.amount),
              };
            }),
          };
        }
      }
    }
  } catch {
    rollover = null;
  }

  return (
    <div
      style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
      }}
    >
      <h1
        style={{
          fontFamily: "'Fredoka', Inter, sans-serif",
          fontSize: "24px",
          margin: 0,
        }}
      >
        Budget
      </h1>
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
      <BudgetBoard
        payrolls={payrollOptions}
        selectedPayrollId={selectedPayroll.id}
        moved={selectedPayroll.moved_at !== null}
        movedAt={selectedPayroll.moved_at}
        defaultLeftoverEnvelopeId={selectedPayroll.leftover_envelope_id}
        sections={sectionRows}
        income={incomeRows}
        leftoverMinor={leftoverAmount.amountMinor}
        currency={{
          code: currency,
          symbol: phpMeta?.symbol ?? "₱",
          decimals: phpMeta?.decimals ?? 2,
        }}
        accounts={(accounts ?? []).map((a) => ({ id: a.id, name: a.name }))}
        envelopes={(envelopes ?? []).map((e) => ({
          id: e.id,
          name: e.name,
          kind: e.kind,
        }))}
        futureSpendableEnvelopes={futureSpendableEnvelopes}
        transfers={transferRows}
      />
    </div>
  );
}
