import {
  AllocateSheet,
  type AllocatableOccurrence,
} from "@/components/cards/allocate-sheet";
import { AddCardSheet } from "@/components/cards/add-card-sheet";
import {
  AddChargeSheet,
  type BudgetItemOption,
} from "@/components/cards/add-charge-sheet";
import { CardsHero, type CardsHeroLine } from "@/components/cards/CardsHero";
import { ChargesTable, type ChargeRow } from "@/components/cards/charges-table";
import { CoverageLegend } from "@/components/cards/CoverageLegend";
import {
  StatementRow,
  type CoverageTotals,
  type DueTone,
} from "@/components/cards/StatementRow";
import {
  categorize,
  loadCardBudgetPayrollMap,
  loadStatementGroups,
  type StatementGroup,
} from "@/lib/cards/statements";
import { statementStatus } from "@/lib/engine/cards";
import { BASE_CURRENCY, formatMoney } from "@/lib/engine/money";
import { createClient } from "@/lib/supabase/server";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(`${fromIso}T00:00:00Z`).getTime();
  const to = new Date(`${toIso}T00:00:00Z`).getTime();
  return Math.round((to - from) / 86_400_000);
}

const PAY_SOURCE_DISPLAY: Record<string, string> = {
  envelope: "Envelope",
  card_budget: "Card budget",
  outside: "Outside money",
  unallocated: "Not allocated yet",
};

export default async function CardsPage() {
  const supabase = await createClient();

  const [
    { groups, cardsById },
    cardBudgetPayrollMap,
    { data: budgetItems },
    { data: currencies },
    { data: envelopes },
    { data: accounts },
    { data: categories },
    { data: cards },
    { data: banks },
  ] = await Promise.all([
    loadStatementGroups(supabase),
    loadCardBudgetPayrollMap(supabase),
    supabase
      .from("budget_items")
      .select("id, name, amount, account_id, section_id")
      .eq("target_kind", "card_bill"),
    supabase.from("currencies").select("code, symbol, decimals"),
    supabase
      .from("envelopes")
      .select("id, name, kind")
      .in("kind", ["spendable", "fund"]),
    supabase.from("accounts").select("id, name, currency"),
    supabase.from("categories").select("id, name"),
    supabase.from("cards").select("id, name"),
    supabase.from("banks").select("id, name"),
  ]);

  const { data: allCharges } = await supabase
    .from("card_charges")
    .select(
      "id, card_id, charged_on, amount, description, installments, repeat_monthly, pay_source",
    );

  const phpMeta = (currencies ?? []).find((c) => c.code === BASE_CURRENCY) ?? {
    code: BASE_CURRENCY,
    symbol: "₱",
    decimals: 2,
  };
  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: BASE_CURRENCY }, phpMeta);

  const payrollIds = [
    ...new Set([...cardBudgetPayrollMap.values()].map((v) => v.payrollId)),
  ];
  const { data: payrolls } =
    payrollIds.length > 0
      ? await supabase
          .from("payrolls")
          .select("id, pay_date")
          .in("id", payrollIds)
      : { data: [] };
  const payrollById = new Map((payrolls ?? []).map((p) => [p.id, p]));

  const chargeIds = [
    ...new Set(
      [...groups.values()].flatMap((g) => g.occurrences.map((o) => o.chargeId)),
    ),
  ];
  const { data: chargeDescriptions } =
    chargeIds.length > 0
      ? await supabase
          .from("card_charges")
          .select("id, description")
          .in("id", chargeIds)
      : { data: [] };
  const descriptionByChargeId = new Map(
    (chargeDescriptions ?? []).map((c) => [c.id, c.description]),
  );

  const toPay: { key: string; group: StatementGroup }[] = [];
  const buildingUp: { key: string; group: StatementGroup }[] = [];
  for (const [key, group] of groups) {
    const card = cardsById.get(group.cardId);
    if (!card) continue;
    const status = statementStatus(card, group.cutoffOn, today());
    (status === "billed" ? toPay : buildingUp).push({ key, group });
  }
  toPay.sort((a, b) => a.group.cutoffOn.localeCompare(b.group.cutoffOn));
  buildingUp.sort((a, b) => a.group.cutoffOn.localeCompare(b.group.cutoffOn));

  function coverageOf(group: StatementGroup): CoverageTotals {
    const totals: CoverageTotals = { ready: 0, future: 0, none: 0 };
    for (const { occurrence, source } of group.occurrences) {
      const category = categorize(source, cardBudgetPayrollMap);
      if (category === "none") totals.none += occurrence.amount.amountMinor;
      else if (category === "card_budget_future")
        totals.future += occurrence.amount.amountMinor;
      else totals.ready += occurrence.amount.amountMinor;
    }
    return totals;
  }

  function totalOf(group: StatementGroup): number {
    return group.occurrences.reduce(
      (sum, o) => sum + o.occurrence.amount.amountMinor,
      0,
    );
  }

  function unallocatedOf(group: StatementGroup): AllocatableOccurrence[] {
    return group.occurrences
      .filter(({ source }) => source.paySource === "unallocated")
      .map(({ occurrence, chargeId }) => ({
        chargeId,
        occurrenceIndex: occurrence.occurrenceIndex,
        description: descriptionByChargeId.get(chargeId) ?? "Charge",
        amountFormatted: money(occurrence.amount.amountMinor),
      }));
  }

  // CC-8: ready to pay once nothing is left unallocated or waiting on a payroll.
  function canMarkPaidOf(group: StatementGroup): boolean {
    const coverage = coverageOf(group);
    return coverage.none === 0 && coverage.future === 0;
  }

  // Hero: totals across unpaid billed statements only (what's actually owed right now).
  const heroCategoryTotals = { envelope_outside: 0, none: 0 };
  const payrollBudgetTotals = new Map<
    string,
    { amount: number; used: number }
  >();
  let heroTotal = 0;
  for (const { group } of toPay) {
    heroTotal += totalOf(group);
    for (const { occurrence, source } of group.occurrences) {
      const category = categorize(source, cardBudgetPayrollMap);
      if (category === "envelope_outside")
        heroCategoryTotals.envelope_outside += occurrence.amount.amountMinor;
      else if (category === "none")
        heroCategoryTotals.none += occurrence.amount.amountMinor;
      else if (source.budgetItemId) {
        const payrollId = cardBudgetPayrollMap.get(
          source.budgetItemId,
        )?.payrollId;
        if (payrollId) {
          const entry = payrollBudgetTotals.get(payrollId) ?? {
            amount: 0,
            used: 0,
          };
          entry.used += occurrence.amount.amountMinor;
          payrollBudgetTotals.set(payrollId, entry);
        }
      }
    }
  }
  for (const item of budgetItems ?? []) {
    const payrollId = cardBudgetPayrollMap.get(item.id)?.payrollId;
    if (!payrollId) continue;
    const entry = payrollBudgetTotals.get(payrollId) ?? { amount: 0, used: 0 };
    entry.amount += item.amount;
    payrollBudgetTotals.set(payrollId, entry);
  }

  const heroLines: CardsHeroLine[] = [];
  for (const [payrollId, { amount, used }] of payrollBudgetTotals) {
    const payroll = payrollById.get(payrollId);
    if (!payroll) continue;
    const left = amount - used;
    heroLines.push({
      label: `${payroll.pay_date} payroll`,
      value: left >= 0 ? `${money(left)} left` : `${money(-left)} over`,
    });
  }
  if (heroCategoryTotals.envelope_outside > 0) {
    heroLines.push({
      label: "From envelope or outside",
      value: money(heroCategoryTotals.envelope_outside),
    });
  }
  if (heroCategoryTotals.none > 0) {
    heroLines.push({
      label: "Not allocated",
      value: money(heroCategoryTotals.none),
    });
  }

  const budgetItemOptions: BudgetItemOption[] = (budgetItems ?? []).map(
    (item) => {
      const payrollId = cardBudgetPayrollMap.get(item.id)?.payrollId;
      const payroll = payrollId ? payrollById.get(payrollId) : undefined;
      return {
        id: item.id,
        label: payroll
          ? `${item.name} · ${payroll.pay_date} payroll`
          : item.name,
      };
    },
  );
  const envelopeOptions = (envelopes ?? []).map((e) => ({
    id: e.id,
    name: e.name,
  }));
  const accountOptions = (accounts ?? []).map((a) => ({
    id: a.id,
    name: a.name,
    currency: a.currency,
  }));

  const chargeRows: ChargeRow[] = (allCharges ?? [])
    .map((c) => ({
      id: c.id,
      cardId: c.card_id,
      cardName: cardsById.get(c.card_id)?.name ?? "Card",
      chargedOn: c.charged_on,
      description: c.description,
      amountFormatted: money(c.amount),
      repeatLabel: c.installments
        ? `${c.installments} months`
        : c.repeat_monthly
          ? "Repeats monthly"
          : null,
      paySourceLabel: PAY_SOURCE_DISPLAY[c.pay_source] ?? c.pay_source,
    }))
    .sort((a, b) => b.chargedOn.localeCompare(a.chargedOn));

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
        Credit cards
      </h1>
      <CardsHero totalFormatted={money(heroTotal)} lines={heroLines} />
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
        <AddCardSheet
          banks={(banks ?? []).map((b) => ({ id: b.id, name: b.name }))}
        />
        <AddChargeSheet
          cards={(cards ?? []).map((c) => ({ id: c.id, name: c.name }))}
          envelopes={envelopeOptions}
          accounts={accountOptions}
          categories={categories ?? []}
          budgetItems={budgetItemOptions}
          currencyDecimals={Object.fromEntries(
            (currencies ?? []).map((c) => [c.code, c.decimals]),
          )}
        />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <h2 style={{ fontSize: "15px", margin: 0 }}>Statements to pay</h2>
        {toPay.length === 0 && (
          <p style={{ color: "#5B6661", fontSize: "13px", margin: 0 }}>
            Nothing to pay right now.
          </p>
        )}
        {toPay.map(({ key, group }) => {
          const card = cardsById.get(group.cardId)!;
          const dueOn = addDays(group.cutoffOn, card.dueOffsetDays);
          const days = daysBetween(today(), dueOn);
          const tone: DueTone = days < 0 ? "late" : days <= 7 ? "soon" : "ok";
          const dueText =
            days < 0
              ? `Overdue · was due ${dueOn}`
              : days === 0
                ? "Due today"
                : `Due ${dueOn} · in ${days} day${days === 1 ? "" : "s"}`;
          const coverage = coverageOf(group);
          return (
            <StatementRow
              key={key}
              cardName={card.name}
              subtitle={`${group.cutoffOn} statement`}
              totalFormatted={money(totalOf(group))}
              dueText={dueText}
              dueTone={tone}
              coverage={coverage}
              notAllocatedFormatted={
                coverage.none > 0 ? money(coverage.none) : null
              }
              actions={
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <AllocateSheet
                    cardId={group.cardId}
                    cutoffOn={group.cutoffOn}
                    unallocated={unallocatedOf(group)}
                    canMarkPaid={canMarkPaidOf(group)}
                    envelopes={envelopeOptions}
                    accounts={accountOptions}
                    budgetItems={budgetItemOptions}
                  />
                  <a
                    href={`/api/cards/${group.cardId}/statements/${group.cutoffOn}/export`}
                    style={{ fontSize: "12px", color: "#5B6661" }}
                  >
                    Export CSV
                  </a>
                </div>
              }
            />
          );
        })}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <h2 style={{ fontSize: "15px", margin: 0 }}>Building up</h2>
        {buildingUp.length === 0 && (
          <p style={{ color: "#5B6661", fontSize: "13px", margin: 0 }}>
            Nothing building up.
          </p>
        )}
        {buildingUp.map(({ key, group }) => {
          const card = cardsById.get(group.cardId)!;
          const days = daysBetween(today(), group.cutoffOn);
          const coverage = coverageOf(group);
          return (
            <StatementRow
              key={key}
              cardName={card.name}
              subtitle={`${group.occurrences.length} charge${group.occurrences.length === 1 ? "" : "s"} so far`}
              totalFormatted={money(totalOf(group))}
              dueText={
                days === 0
                  ? `Cut-off today`
                  : `Cut-off ${group.cutoffOn} · in ${days} day${days === 1 ? "" : "s"}`
              }
              dueTone="ok"
              coverage={coverage}
              notAllocatedFormatted={
                coverage.none > 0 ? money(coverage.none) : null
              }
              actions={
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    flexWrap: "wrap",
                  }}
                >
                  <AllocateSheet
                    cardId={group.cardId}
                    cutoffOn={group.cutoffOn}
                    unallocated={unallocatedOf(group)}
                    canMarkPaid={false}
                    envelopes={envelopeOptions}
                    accounts={accountOptions}
                    budgetItems={budgetItemOptions}
                  />
                  <a
                    href={`/api/cards/${group.cardId}/statements/${group.cutoffOn}/export`}
                    style={{ fontSize: "12px", color: "#5B6661" }}
                  >
                    Export CSV
                  </a>
                </div>
              }
            />
          );
        })}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <h2 style={{ fontSize: "15px", margin: 0 }}>Charges</h2>
        <ChargesTable
          charges={chargeRows}
          cards={(cards ?? []).map((c) => ({ id: c.id, name: c.name }))}
        />
      </div>

      <CoverageLegend />
    </div>
  );
}
