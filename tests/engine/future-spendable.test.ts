import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/engine/money";
import { planRelease } from "@/lib/engine/future-spendable";

function php(amountMinor: number): Money {
  return { amountMinor, currency: "PHP" };
}

describe("planRelease (FS-2)", () => {
  it("writes a negative/positive pair per line, same account by default", () => {
    const writes = planRelease("env-fs", "env-daily", [
      { accountId: "acc-bdo", amount: php(750_000), toAccountId: "acc-bdo" },
    ]);

    expect(writes).toEqual([
      expect.objectContaining({
        envelopeId: "env-fs",
        accountId: "acc-bdo",
        amountMinor: -750_000,
        currency: "PHP",
      }),
      expect.objectContaining({
        envelopeId: "env-daily",
        accountId: "acc-bdo",
        amountMinor: 750_000,
        currency: "PHP",
      }),
    ]);
  });

  it("routes a line to a different target account when one is given", () => {
    const writes = planRelease("env-fs", "env-daily", [
      {
        accountId: "acc-gcash",
        amount: php(250_000),
        toAccountId: "acc-other",
      },
    ]);

    expect(writes[1]).toEqual(
      expect.objectContaining({
        envelopeId: "env-daily",
        accountId: "acc-other",
      }),
    );
  });

  it("splits several accounts into independent pairs sharing no link", () => {
    const writes = planRelease("env-fs", "env-daily", [
      { accountId: "acc-bdo", amount: php(500_000), toAccountId: "acc-bdo" },
      {
        accountId: "acc-gcash",
        amount: php(250_000),
        toAccountId: "acc-other",
      },
    ]);

    expect(writes).toHaveLength(4);
    const linkKeys = new Set(writes.map((w) => w.linkKey));
    expect(linkKeys.size).toBe(2);
  });

  it("pairs each line's two writes under the same linkKey", () => {
    const writes = planRelease("env-fs", "env-daily", [
      { accountId: "acc-bdo", amount: php(500_000), toAccountId: "acc-bdo" },
    ]);
    expect(writes[0].linkKey).toBe(writes[1].linkKey);
  });
});
