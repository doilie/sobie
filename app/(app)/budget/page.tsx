import { AddPaydayButton } from "@/components/spend/AddPaydayButton";
import {
  BudgetBoard,
  type BudgetItemRow,
  type BudgetSectionRow,
  type IncomeLineRow,
  type PayrollOption,
  type TransferRow,
} from "@/components/budget/BudgetBoard";
import { leftover, type BudgetItem } from "@/lib/engine/payroll";
import { createClient } from "@/lib/supabase/server";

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

  const [
    { data: sections },
    { data: income },
    { data: accounts },
    { data: envelopes },
    { data: currencies },
    { data: transfers },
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
    supabase.from("envelopes").select("id, name, kind"),
    supabase.from("currencies").select("code, symbol, decimals"),
    supabase
      .from("transfers")
      .select("id, from_account_id, to_account_id, amount, done_at")
      .eq("payroll_id", selectedPayroll.id),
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
        transfers={transferRows}
      />
    </div>
  );
}
