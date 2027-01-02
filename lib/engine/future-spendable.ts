import type { Money } from "@/lib/engine/money";
import type { LedgerWrite } from "@/lib/engine/rollover";

export type ReleaseLine = {
  accountId: string;
  amount: Money;
  toAccountId: string;
};

// FS-2: release is manual and owner-initiated, one or more source accounts at a time, each
// independently routable to a target account in the release-target envelope - same
// negative-source/positive-destination pairing lib/engine/rollover.ts's applyRollover writes,
// just without rollover's single envelope-wide account override.
export function planRelease(
  envelopeId: string,
  releaseTargetEnvelopeId: string,
  lines: ReleaseLine[],
): LedgerWrite[] {
  const writes: LedgerWrite[] = [];
  lines.forEach((line, index) => {
    const linkKey = `future-spendable-release-${index}`;
    writes.push({
      envelopeId,
      accountId: line.accountId,
      amountMinor: -line.amount.amountMinor,
      currency: line.amount.currency,
      description: "Future Spendable release",
      linkKey,
    });
    writes.push({
      envelopeId: releaseTargetEnvelopeId,
      accountId: line.toAccountId,
      amountMinor: line.amount.amountMinor,
      currency: line.amount.currency,
      description: "Future Spendable release",
      linkKey,
    });
  });
  return writes;
}

export type FutureSpendableFill = {
  envelopeId: string;
  releaseOn: string;
  amount: Money;
};

export type FutureSpendableReleased = {
  envelopeId: string;
  amount: Money;
};

// FS-3: a release can be partial (FS-2's line amounts default to the full balance but aren't
// locked to it), so the forecast can't just trust each fill's original amount - it nets out
// what's already been released, oldest planned release first (the order money actually becomes
// due), so two fills for the same envelope never together show more "still pending" than what's
// truly left in it.
export function pendingFutureSpendableBalances(
  fills: FutureSpendableFill[],
  released: FutureSpendableReleased[],
): { releaseOn: string; amount: Money }[] {
  const releasedByEnvelope = new Map(
    released.map((r) => [r.envelopeId, r.amount.amountMinor]),
  );
  const fillsByEnvelope = new Map<string, FutureSpendableFill[]>();
  for (const fill of fills) {
    const list = fillsByEnvelope.get(fill.envelopeId) ?? [];
    list.push(fill);
    fillsByEnvelope.set(fill.envelopeId, list);
  }

  const result: { releaseOn: string; amount: Money }[] = [];
  for (const [envelopeId, envelopeFills] of fillsByEnvelope) {
    let remainingToConsume = releasedByEnvelope.get(envelopeId) ?? 0;
    const sorted = [...envelopeFills].sort((a, b) =>
      a.releaseOn.localeCompare(b.releaseOn),
    );
    for (const fill of sorted) {
      const consumed = Math.min(remainingToConsume, fill.amount.amountMinor);
      remainingToConsume -= consumed;
      const amountMinor = fill.amount.amountMinor - consumed;
      if (amountMinor > 0) {
        result.push({
          releaseOn: fill.releaseOn,
          amount: { amountMinor, currency: fill.amount.currency },
        });
      }
    }
  }
  return result;
}
