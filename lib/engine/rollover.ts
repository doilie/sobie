import type { Money } from "@/lib/engine/money";
import type { SpendingPeriod } from "@/lib/engine/periods";

export type SpendableEnvelope = {
  id: string;
  rollsIntoEnvelopeId: string | null;
  rollsIntoAccountId: string | null;
  // Same shape lib/engine/ledger.ts's envelopeAccountBreakdown returns, so callers can pass it
  // straight through.
  accountBalances: { accountId: string; amount: Money }[];
};

export type RolloverLine = {
  envelopeId: string;
  toEnvelopeId: string;
  accountId: string;
  toAccountId: string;
  amount: Money;
};

export type RolloverPlan = {
  period: SpendingPeriod;
  lines: RolloverLine[];
};

// SP-3/SP-4: an envelope with neither rolls_into field set just keeps its balance where it
// already is - there's nothing to roll over. One field set carries the leftover sideways within
// the same account (a move) or into a different account holding the same envelope (a bank
// transfer the owner still has to make by hand, per SP-4); both set combines into one line that
// moves and transfers at once. Cross-currency rolls_into_account_id targets aren't supported:
// the write carries the source balance's own currency through unconverted.
export function planRollover(
  period: SpendingPeriod,
  envelopes: SpendableEnvelope[],
): RolloverPlan {
  const lines: RolloverLine[] = [];
  for (const envelope of envelopes) {
    const toEnvelopeId = envelope.rollsIntoEnvelopeId ?? envelope.id;
    const toAccountIdOverride = envelope.rollsIntoAccountId;
    if (toEnvelopeId === envelope.id && !toAccountIdOverride) continue;

    for (const { accountId, amount } of envelope.accountBalances) {
      if (amount.amountMinor === 0) continue;
      lines.push({
        envelopeId: envelope.id,
        toEnvelopeId,
        accountId,
        toAccountId: toAccountIdOverride ?? accountId,
        amount,
      });
    }
  }
  return { period, lines };
}

export type LedgerWrite = {
  envelopeId: string;
  accountId: string;
  amountMinor: number;
  currency: string;
  description: string;
  // Pairs a line's two writes (the negative source leg and the positive destination leg) so the
  // server action can assign one shared link_id per pair - kept as a plain key, not a real id,
  // so this stays a pure function (no crypto.randomUUID side effect).
  linkKey: string;
};

export function applyRollover(plan: RolloverPlan): LedgerWrite[] {
  const writes: LedgerWrite[] = [];
  plan.lines.forEach((line, index) => {
    const linkKey = `rollover-${index}`;
    writes.push({
      envelopeId: line.envelopeId,
      accountId: line.accountId,
      amountMinor: -line.amount.amountMinor,
      currency: line.amount.currency,
      description: "Rollover",
      linkKey,
    });
    writes.push({
      envelopeId: line.toEnvelopeId,
      accountId: line.toAccountId,
      amountMinor: line.amount.amountMinor,
      currency: line.amount.currency,
      description: "Rollover",
      linkKey,
    });
  });
  return writes;
}
