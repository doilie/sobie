import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/engine/money";
import {
  cardCoverageWindow,
  isPayrollLocked,
  leftover,
  planMoveToActual,
  type BudgetItem,
  type IncomeLine,
} from "@/lib/engine/payroll";

function php(amountMinor: number): Money {
  return { amountMinor, currency: "PHP" };
}

describe("leftover (PB-2)", () => {
  it("matches the spec's worked example: 90,000 income, 51,471 allocated, 38,529 leftover", () => {
    const income = [php(9_000_000)];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(5_147_100),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-1",
      },
    ];
    expect(leftover(income, items)).toEqual(php(3_852_900));
  });

  it("sums multiple income lines", () => {
    const income = [php(8_000_000), php(1_000_000)];
    expect(leftover(income, [])).toEqual(php(9_000_000));
  });

  it("counts items of every target_kind toward allocated", () => {
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(100_000),
        targetKind: "envelope",
        targetEnvelopeId: "e1",
        accountId: "a1",
      },
      {
        id: "i2",
        amount: php(200_000),
        targetKind: "spendable",
        targetEnvelopeId: "e2",
        accountId: "a1",
      },
      {
        id: "i3",
        amount: php(300_000),
        targetKind: "card_bill",
        targetEnvelopeId: null,
        accountId: "a2",
      },
    ];
    expect(leftover([php(1_000_000)], items)).toEqual(php(400_000));
  });

  it("can go negative when items exceed income", () => {
    expect(
      leftover(
        [php(100_000)],
        [
          {
            id: "i1",
            amount: php(150_000),
            targetKind: "envelope",
            targetEnvelopeId: "e1",
            accountId: "a1",
          },
        ],
      ),
    ).toEqual(php(-50_000));
  });
});

describe("isPayrollLocked (PB-4, VI)", () => {
  it("is false when moved_at is null", () => {
    expect(isPayrollLocked({ movedAt: null })).toBe(false);
  });

  it("is false when moved_at is undefined", () => {
    expect(isPayrollLocked({})).toBe(false);
  });

  it("is true once moved_at is set", () => {
    expect(isPayrollLocked({ movedAt: "2026-12-30T00:00:00Z" })).toBe(true);
  });
});

describe("cardCoverageWindow (PB-6)", () => {
  it("covers up to the card's first cut-off after the payroll when it falls later this month", () => {
    expect(cardCoverageWindow("2026-12-15", "2027-01-15", 20)).toEqual({
      from: "2026-12-15",
      to: "2026-12-20",
    });
  });

  it("rolls over to next month when the cut-off day already passed this month", () => {
    expect(cardCoverageWindow("2026-12-15", "2027-01-15", 10)).toEqual({
      from: "2026-12-15",
      to: "2027-01-10",
    });
  });

  it("clamps a cut-off day past the end of a shorter month", () => {
    // February 2027 has 28 days - cutoff day 31 clamps to the 28th.
    expect(cardCoverageWindow("2027-02-01", "2027-03-01", 31)).toEqual({
      from: "2027-02-01",
      to: "2027-02-28",
    });
  });

  it("bounds the window to the day before the next payroll, even if the cut-off would land later", () => {
    expect(cardCoverageWindow("2026-12-15", "2026-12-20", 25)).toEqual({
      from: "2026-12-15",
      to: "2026-12-19",
    });
  });
});

describe("planMoveToActual (PB-2, PB-3)", () => {
  it("fills an envelope item's full amount into its own account when income already sits there", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-1" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(600_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-1",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-1");

    expect(plan.envelopeFills).toContainEqual({
      envelopeId: "env-1",
      accountId: "acc-1",
      amount: php(600_000),
    });
    expect(plan.envelopeFills).toContainEqual({
      envelopeId: "env-leftover",
      accountId: "acc-1",
      amount: php(400_000),
    });
    expect(plan.transfers).toEqual([]);
  });

  it("does not fill an envelope for a leftover of zero", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(600_000), accountId: "acc-1" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(600_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-1",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-1");
    expect(plan.envelopeFills).toEqual([
      { envelopeId: "env-1", accountId: "acc-1", amount: php(600_000) },
    ]);
  });

  it("lists a transfer when an item's account differs from the income account", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-income" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(300_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-bills",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-income");

    expect(plan.transfers).toEqual([
      {
        fromAccountId: "acc-income",
        toAccountId: "acc-bills",
        amount: php(300_000),
      },
    ]);
    expect(plan.envelopeFills).toContainEqual({
      envelopeId: "env-1",
      accountId: "acc-bills",
      amount: php(300_000),
    });
  });

  it("draws down a card_bill item's account without producing an envelope fill for it", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-income" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(200_000),
        targetKind: "card_bill",
        targetEnvelopeId: null,
        accountId: "acc-card",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-income");

    expect(plan.envelopeFills.some((f) => f.accountId === "acc-card")).toBe(
      false,
    );
    expect(plan.transfers).toEqual([
      {
        fromAccountId: "acc-income",
        toAccountId: "acc-card",
        amount: php(200_000),
      },
    ]);
  });

  it("fills a card_bill item's own card_budget envelope when one is mapped for it (CC-4, CC-5)", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-income" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(200_000),
        targetKind: "card_bill",
        targetEnvelopeId: null,
        accountId: "acc-card",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-income", {
      i1: "env-card-budget",
    });

    expect(plan.envelopeFills).toContainEqual({
      envelopeId: "env-card-budget",
      accountId: "acc-card",
      amount: php(200_000),
    });
  });

  it("nets transfers across several accounts to the minimum number needed", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(500_000), accountId: "acc-a" },
      { name: "Bonus", amount: php(500_000), accountId: "acc-b" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(700_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-c",
      },
      {
        id: "i2",
        amount: php(300_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-2",
        accountId: "acc-b",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-a");

    const totalIn = plan.transfers.reduce(
      (sum, t) => sum + t.amount.amountMinor,
      0,
    );
    expect(totalIn).toBe(700_000);
    const intoC = plan.transfers
      .filter((t) => t.toAccountId === "acc-c")
      .reduce((s, t) => s + t.amount.amountMinor, 0);
    expect(intoC).toBe(700_000);
  });
});

describe("planMoveToActual stamps releaseOn for future_spendable fills (FS-1)", () => {
  it("stamps releaseOn as payrollDate + the envelope's offset when one is mapped", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-1" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(750_000),
        targetKind: "future_spendable",
        targetEnvelopeId: "env-fs",
        accountId: "acc-1",
      },
    ];
    const plan = planMoveToActual(
      income,
      items,
      "env-leftover",
      "acc-1",
      {},
      "2026-12-30",
      { "env-fs": 15 },
    );

    expect(plan.envelopeFills).toContainEqual({
      envelopeId: "env-fs",
      accountId: "acc-1",
      amount: php(750_000),
      releaseOn: "2027-01-14",
    });
  });

  it("leaves releaseOn unset on an ordinary envelope fill not in the offset map", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-1" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(600_000),
        targetKind: "envelope",
        targetEnvelopeId: "env-1",
        accountId: "acc-1",
      },
    ];
    const plan = planMoveToActual(
      income,
      items,
      "env-leftover",
      "acc-1",
      {},
      "2026-12-30",
      { "env-fs": 15 },
    );

    const fill = plan.envelopeFills.find((f) => f.envelopeId === "env-1");
    expect(fill?.releaseOn).toBeUndefined();
  });

  it("leaves releaseOn unset when no payrollDate is given at all", () => {
    const income: IncomeLine[] = [
      { name: "Salary", amount: php(1_000_000), accountId: "acc-1" },
    ];
    const items: BudgetItem[] = [
      {
        id: "i1",
        amount: php(750_000),
        targetKind: "future_spendable",
        targetEnvelopeId: "env-fs",
        accountId: "acc-1",
      },
    ];
    const plan = planMoveToActual(income, items, "env-leftover", "acc-1");

    const fill = plan.envelopeFills.find((f) => f.envelopeId === "env-fs");
    expect(fill?.releaseOn).toBeUndefined();
  });
});
