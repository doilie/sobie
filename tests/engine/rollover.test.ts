import { describe, expect, it } from "vitest";
import {
  applyRollover,
  planRollover,
  type SpendableEnvelope,
} from "@/lib/engine/rollover";
import type { SpendingPeriod } from "@/lib/engine/periods";

const period: SpendingPeriod = { start: "2026-12-30", end: "2026-12-31" };

function envelope(overrides: Partial<SpendableEnvelope>): SpendableEnvelope {
  return {
    id: "daily",
    rollsIntoEnvelopeId: null,
    rollsIntoAccountId: null,
    accountBalances: [],
    ...overrides,
  };
}

describe("planRollover (SP-3, SP-4)", () => {
  it("produces no lines for an envelope with neither rolls_into field set", () => {
    const plan = planRollover(period, [
      envelope({
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 50_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    expect(plan.lines).toEqual([]);
  });

  it("skips a zero balance even when a rollover rule is set", () => {
    const plan = planRollover(period, [
      envelope({
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          { accountId: "bdo", amount: { amountMinor: 0, currency: "PHP" } },
        ],
      }),
    ]);
    expect(plan.lines).toEqual([]);
  });

  it("moves the full balance to another envelope, same account", () => {
    const plan = planRollover(period, [
      envelope({
        id: "dining",
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 50_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    expect(plan.lines).toEqual([
      {
        envelopeId: "dining",
        toEnvelopeId: "savings",
        accountId: "bdo",
        toAccountId: "bdo",
        amount: { amountMinor: 50_000, currency: "PHP" },
      },
    ]);
  });

  it("transfers the full balance to another account, same envelope", () => {
    const plan = planRollover(period, [
      envelope({
        rollsIntoAccountId: "wallet",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 30_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    expect(plan.lines).toEqual([
      {
        envelopeId: "daily",
        toEnvelopeId: "daily",
        accountId: "bdo",
        toAccountId: "wallet",
        amount: { amountMinor: 30_000, currency: "PHP" },
      },
    ]);
  });

  it("combines both fields into one move-and-transfer line", () => {
    const plan = planRollover(period, [
      envelope({
        rollsIntoEnvelopeId: "savings",
        rollsIntoAccountId: "wallet",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 30_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    expect(plan.lines).toEqual([
      {
        envelopeId: "daily",
        toEnvelopeId: "savings",
        accountId: "bdo",
        toAccountId: "wallet",
        amount: { amountMinor: 30_000, currency: "PHP" },
      },
    ]);
  });

  it("produces one line per non-zero account when a rollover rule is set", () => {
    const plan = planRollover(period, [
      envelope({
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 20_000, currency: "PHP" },
          },
          { accountId: "gcash", amount: { amountMinor: 0, currency: "PHP" } },
          {
            accountId: "wallet",
            amount: { amountMinor: 5_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    expect(plan.lines).toHaveLength(2);
    expect(plan.lines.map((l) => l.accountId).sort()).toEqual([
      "bdo",
      "wallet",
    ]);
  });
});

describe("applyRollover (SP-3, SP-4)", () => {
  it("writes a negative leg on the source and a positive leg on the destination, sharing a linkKey", () => {
    const plan = planRollover(period, [
      envelope({
        id: "dining",
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 50_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    const writes = applyRollover(plan);
    expect(writes).toHaveLength(2);
    const [from, to] = writes;
    expect(from).toMatchObject({
      envelopeId: "dining",
      accountId: "bdo",
      amountMinor: -50_000,
    });
    expect(to).toMatchObject({
      envelopeId: "savings",
      accountId: "bdo",
      amountMinor: 50_000,
    });
    expect(from.linkKey).toBe(to.linkKey);
  });

  it("nets to zero across every write, since rollover only moves money, never creates it", () => {
    const plan = planRollover(period, [
      envelope({
        id: "dining",
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 50_000, currency: "PHP" },
          },
        ],
      }),
      envelope({
        id: "daily",
        rollsIntoAccountId: "wallet",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 30_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    const writes = applyRollover(plan);
    const total = writes.reduce((sum, w) => sum + w.amountMinor, 0);
    expect(total).toBe(0);
  });

  it("gives each line its own linkKey", () => {
    const plan = planRollover(period, [
      envelope({
        id: "dining",
        rollsIntoEnvelopeId: "savings",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 50_000, currency: "PHP" },
          },
        ],
      }),
      envelope({
        id: "daily",
        rollsIntoAccountId: "wallet",
        accountBalances: [
          {
            accountId: "bdo",
            amount: { amountMinor: 30_000, currency: "PHP" },
          },
        ],
      }),
    ]);
    const writes = applyRollover(plan);
    const linkKeys = new Set(writes.map((w) => w.linkKey));
    expect(linkKeys.size).toBe(2);
  });
});
