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
