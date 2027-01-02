import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/engine/money";
import {
  pendingFutureSpendableBalances,
  planRelease,
} from "@/lib/engine/future-spendable";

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

describe("pendingFutureSpendableBalances (FS-3)", () => {
  it("returns a fill unchanged when nothing's been released", () => {
    const result = pendingFutureSpendableBalances(
      [{ envelopeId: "env-fs", releaseOn: "2027-02-05", amount: php(750_000) }],
      [],
    );
    expect(result).toEqual([{ releaseOn: "2027-02-05", amount: php(750_000) }]);
  });

  it("drops a fill that's been fully released", () => {
    const result = pendingFutureSpendableBalances(
      [{ envelopeId: "env-fs", releaseOn: "2027-02-05", amount: php(750_000) }],
      [{ envelopeId: "env-fs", amount: php(750_000) }],
    );
    expect(result).toEqual([]);
  });

  it("nets a partial release against that fill", () => {
    const result = pendingFutureSpendableBalances(
      [{ envelopeId: "env-fs", releaseOn: "2027-02-05", amount: php(750_000) }],
      [{ envelopeId: "env-fs", amount: php(300_000) }],
    );
    expect(result).toEqual([{ releaseOn: "2027-02-05", amount: php(450_000) }]);
  });

  it("consumes the earliest planned release first across two fills", () => {
    const result = pendingFutureSpendableBalances(
      [
        { envelopeId: "env-fs", releaseOn: "2027-03-01", amount: php(200_000) },
        { envelopeId: "env-fs", releaseOn: "2027-02-05", amount: php(100_000) },
      ],
      [{ envelopeId: "env-fs", amount: php(150_000) }],
    );
    expect(result).toEqual([{ releaseOn: "2027-03-01", amount: php(150_000) }]);
  });

  it("keeps envelopes independent", () => {
    const result = pendingFutureSpendableBalances(
      [
        {
          envelopeId: "env-fs-a",
          releaseOn: "2027-02-05",
          amount: php(100_000),
        },
        {
          envelopeId: "env-fs-b",
          releaseOn: "2027-02-05",
          amount: php(200_000),
        },
      ],
      [{ envelopeId: "env-fs-a", amount: php(100_000) }],
    );
    expect(result).toEqual([{ releaseOn: "2027-02-05", amount: php(200_000) }]);
  });
});
