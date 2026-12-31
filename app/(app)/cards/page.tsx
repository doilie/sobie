import {
  AddChargeSheet,
  type BudgetItemOption,
} from "@/components/cards/add-charge-sheet";
import { CardsHero, type CardsHeroLine } from "@/components/cards/CardsHero";
import { CoverageLegend } from "@/components/cards/CoverageLegend";
import {
  StatementRow,
  type CoverageTotals,
  type DueTone,
} from "@/components/cards/StatementRow";
import {
  expandChargeOccurrences,
  statementFor,
  statementStatus,
  type CardChargePlan,
  type ChargeOccurrence,
  type PaySource,
} from "@/lib/engine/cards";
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

type EffectiveSource = {
  paySource: PaySource;
  budgetItemId: string | null;
};

type Category =
  "envelope_outside" | "card_budget_ready" | "card_budget_future" | "none";

function categorize(
  source: EffectiveSource,
  movedByBudgetItemId: Map<string, boolean>,
): Category {
  if (source.paySource === "unallocated") return "none";
  if (source.paySource === "card_budget") {
    return movedByBudgetItemId.get(source.budgetItemId ?? "")
      ? "card_budget_ready"
      : "card_budget_future";
  }
  return "envelope_outside";
}

export default async function CardsPage() {
  const supabase = await createClient();

  const [
    { data: cards },
    { data: charges },
    { data: allocations },
    { data: payments },
    { data: budgetItems },
    { data: currencies },
    { data: envelopes },
    { data: accounts },
    { data: categories },
  ] = await Promise.all([
    supabase.from("cards").select("id, name, cutoff_day, due_offset_days"),
    supabase
      .from("card_charges")
      .select(
        "id, card_id, charged_on, amount, pay_source, source_envelope_id, source_account_id, budget_item_id, installments, repeat_monthly",
      ),
    supabase
      .from("charge_allocations")
      .select(
        "charge_id, occurrence_index, pay_source, source_envelope_id, source_account_id, budget_item_id",
      ),
    supabase.from("statement_payments").select("card_id, cutoff_on"),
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
  ]);

  const phpMeta = (currencies ?? []).find((c) => c.code === BASE_CURRENCY) ?? {
    code: BASE_CURRENCY,
    symbol: "₱",
    decimals: 2,
  };
  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: BASE_CURRENCY }, phpMeta);

  const sectionIds = [...new Set((budgetItems ?? []).map((i) => i.section_id))];
  const { data: sections } =
    sectionIds.length > 0
      ? await supabase
          .from("budget_sections")
          .select("id, payroll_id")
          .in("id", sectionIds)
      : { data: [] };
  const payrollIdBySectionId = new Map(
    (sections ?? []).map((s) => [s.id, s.payroll_id]),
  );
  const payrollIds = [...new Set((sections ?? []).map((s) => s.payroll_id))];
  const { data: payrolls } =
    payrollIds.length > 0
      ? await supabase
          .from("payrolls")
          .select("id, pay_date, moved_at")
          .in("id", payrollIds)
      : { data: [] };
  const payrollById = new Map((payrolls ?? []).map((p) => [p.id, p]));

  const movedByBudgetItemId = new Map<string, boolean>();
  const payrollIdByBudgetItemId = new Map<string, string>();
  for (const item of budgetItems ?? []) {
    const payrollId = payrollIdBySectionId.get(item.section_id);
    if (!payrollId) continue;
    payrollIdByBudgetItemId.set(item.id, payrollId);
    movedByBudgetItemId.set(
      item.id,
      payrollById.get(payrollId)?.moved_at != null,
    );
  }

  const cardsById = new Map(
    (cards ?? []).map((c) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        cutoffDay: c.cutoff_day,
        dueOffsetDays: c.due_offset_days,
      },
    ]),
  );

  const allocationByChargeAndIndex = new Map(
    (allocations ?? []).map((a) => [`${a.charge_id}:${a.occurrence_index}`, a]),
  );

  const paidStatements = new Set(
    (payments ?? []).map((p) => `${p.card_id}|${p.cutoff_on}`),
  );

  type StatementGroup = {
    cardId: string;
    cutoffOn: string;
    occurrences: { occurrence: ChargeOccurrence; source: EffectiveSource }[];
  };
  const groups = new Map<string, StatementGroup>();

  for (const charge of charges ?? []) {
    const card = cardsById.get(charge.card_id);
    if (!card) continue;
    const plan: CardChargePlan = {
      id: charge.id,
      cardId: charge.card_id,
      chargedOn: charge.charged_on,
      amount: { amountMinor: charge.amount, currency: BASE_CURRENCY },
      installments: charge.installments,
      repeatMonthly: charge.repeat_monthly,
      paySource: charge.pay_source,
      sourceEnvelopeId: charge.source_envelope_id,
      sourceAccountId: charge.source_account_id,
      budgetItemId: charge.budget_item_id,
    };
    const occurrences = expandChargeOccurrences(plan, today());

    for (const occurrence of occurrences) {
      const source: EffectiveSource =
        occurrence.occurrenceIndex === 0
          ? {
              paySource: charge.pay_source,
              budgetItemId: charge.budget_item_id,
            }
          : (() => {
              const alloc = allocationByChargeAndIndex.get(
                `${charge.id}:${occurrence.occurrenceIndex}`,
              );
              return alloc
                ? {
                    paySource: alloc.pay_source,
                    budgetItemId: alloc.budget_item_id,
                  }
                : { paySource: "unallocated" as const, budgetItemId: null };
            })();

      const { cutoffOn } = statementFor(card, occurrence.occursOn);
      const key = `${card.id}|${cutoffOn}`;
      if (paidStatements.has(key)) continue;
      const group: StatementGroup = groups.get(key) ?? {
        cardId: card.id,
        cutoffOn,
        occurrences: [],
      };
      group.occurrences.push({ occurrence, source });
      groups.set(key, group);
    }
  }

  const toPay: { key: string; group: StatementGroup }[] = [];
  const buildingUp: { key: string; group: StatementGroup }[] = [];
  for (const [key, group] of groups) {
    const card = cardsById.get(group.cardId)!;
    const status = statementStatus(card, group.cutoffOn, today());
    (status === "billed" ? toPay : buildingUp).push({ key, group });
  }
  toPay.sort((a, b) => a.group.cutoffOn.localeCompare(b.group.cutoffOn));
  buildingUp.sort((a, b) => a.group.cutoffOn.localeCompare(b.group.cutoffOn));

  function coverageOf(group: StatementGroup): CoverageTotals {
    const totals: CoverageTotals = { ready: 0, future: 0, none: 0 };
    for (const { occurrence, source } of group.occurrences) {
      const category = categorize(source, movedByBudgetItemId);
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
      const category = categorize(source, movedByBudgetItemId);
      if (category === "envelope_outside")
        heroCategoryTotals.envelope_outside += occurrence.amount.amountMinor;
      else if (category === "none")
        heroCategoryTotals.none += occurrence.amount.amountMinor;
      else if (source.budgetItemId) {
        const payrollId = payrollIdByBudgetItemId.get(source.budgetItemId);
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
    const payrollId = payrollIdByBudgetItemId.get(item.id);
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
      const payrollId = payrollIdByBudgetItemId.get(item.id);
      const payroll = payrollId ? payrollById.get(payrollId) : undefined;
      return {
        id: item.id,
        label: payroll
          ? `${item.name} · ${payroll.pay_date} payroll`
          : item.name,
      };
    },
  );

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
      <AddChargeSheet
        cards={(cards ?? []).map((c) => ({ id: c.id, name: c.name }))}
        envelopes={(envelopes ?? []).map((e) => ({ id: e.id, name: e.name }))}
        accounts={(accounts ?? []).map((a) => ({
          id: a.id,
          name: a.name,
          currency: a.currency,
        }))}
        categories={categories ?? []}
        budgetItems={budgetItemOptions}
        currencyDecimals={Object.fromEntries(
          (currencies ?? []).map((c) => [c.code, c.decimals]),
        )}
      />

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
            />
          );
        })}
      </div>

      <CoverageLegend />
    </div>
  );
}
