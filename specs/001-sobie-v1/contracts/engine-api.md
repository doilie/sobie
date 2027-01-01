# Contract: Engine API (`lib/engine/*`)

**Status**: Phase 1 output. The engine is pure TypeScript with no I/O (see `research.md` §3) and is the internal contract every server action and every Vitest/answer-key test calls through. Signatures are the contract; exact field names may be adjusted at implementation time as long as the shape and rule-ID coverage hold.

Conventions: `Money = { amountMinor: number; currency: string }`. Every function is synchronous and total (no network, no throw on bad-but-expectable input — those return a `Result`-style value with a reason code the caller/UI renders).

## `money.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `convert` | `(amount: Money, toCurrency: string, rates: CurrencyRate[]) => Money` | EN-3 |
| `add` / `subtract` | `(a: Money, b: Money) => Money` (same currency only; throws a typed `CurrencyMismatchError` otherwise — a programmer error, not a user-facing one) | I |
| `formatMoney` | `(amount: Money, currency: CurrencyMeta, locale) => string` (half-up rounding already applied on read; this only formats) | I, EN-3 |

## `ledger.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `accountBalance` | `(accountId: string, transactions: Transaction[]) => Money` | II |
| `envelopeBalance` | `(envelopeId: string, transactions: Transaction[], rates) => Money` (summed per account, converted to PHP) | EN-1 |
| `envelopeAccountBreakdown` | `(envelopeId: string, transactions: Transaction[]) => { accountId: string; amount: Money }[]` | EN-1 |
| `moneyTabTotals` | `(accounts: Account[], envelopes: {id: string; groupId: string}[], transactions: Transaction[], rates) => { byLiquidity: Record<Liquidity, Money>; byFundGroup: Record<string, Money> }` (the `envelopes` list is needed to group `byFundGroup`; the original signature omitted it) | EN-5 |

## `periods.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `buildSpendingPeriods` | `(payrolls: {date: ISODate}[], today: ISODate) => SpendingPeriod[]` — splits a >15-day gap at month end/start | SP-3 |
| `currentPeriod` | `(periods: SpendingPeriod[], today: ISODate) => SpendingPeriod` | SP-3 |
| `isEnvelopePending` | `(envelope: {startsOn?: ISODate}, today: ISODate) => boolean` | SP-2 |
| `perDayAllowance` | `(spendableEnvelopes: {balance: Money; pending: boolean}[], period: SpendingPeriod, today: ISODate) => Money` | SP-1 |
| `mood` | `(perDay: Money, threshold: Money) => 'happy' \| 'worried'` | SP-7 |
| `projectedAllowance` | `(period: SpendingPeriod, baselineTotal: Money, pendingReleases: {releaseOn: ISODate; amount: Money}[], notYetMovedBudget: Money) => Money` — sums `pendingReleases` whose `releaseOn` falls within `period`, adds to `baselineTotal`, subtracts `notYetMovedBudget`, divides by the period's day count (no "days left from today" discount - the whole period is still ahead) | FS-3 |

## `future-spendable.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `planRelease` | `(envelopeId: string, releaseTargetEnvelopeId: string, lines: { accountId: string; amount: Money; toAccountId: string }[]) => LedgerWrite[]` (pure preview; one negative/positive pair per line, same shape as `rollover.ts`'s `applyRollover` output; the owner-chosen transfer date is stamped by the server action when inserting, same as `confirmRollover` stamps `occurredAt` today - not part of this pure function, which has no notion of "today") | FS-2 |

## `rollover.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `planRollover` | `(period: SpendingPeriod, envelopes: SpendableEnvelope[]) => RolloverPlan` (list of per-envelope, per-account moves and bank transfers; pure preview, no write) | SP-4 |
| `applyRollover` *(called by the server action only after confirm)* | `(plan: RolloverPlan) => LedgerWriteBatch` | SP-3, SP-4, IV |

## `payroll.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `leftover` | `(income: Money[], items: BudgetItem[]) => Money` | PB-2 |
| `isPayrollLocked` | `(payroll: {movedAt?: ISODateTime}) => boolean` | PB-4, VI |
| `planMoveToActual` | `(payroll: Payroll, items: BudgetItem[], leftoverEnvelopeId: string, leftoverAccountId: string, cardBudgetEnvelopeIds?, futureSpendableOffsetDays?: Record<envelopeId, number>) => { envelopeFills: EnvelopeFill[]; transfers: Transfer[] }` — a fill whose `envelopeId` is a key in `futureSpendableOffsetDays` gets `EnvelopeFill.releaseOn = payroll.payDate + that many days` (FS-1) | PB-2, PB-3, FS-1 |
| `cardCoverageWindow` | `(payrollDate: ISODate, nextPayrollDate: ISODate, cardCutoffDay: number) => { from: ISODate; to: ISODate }` | PB-6 |

## `cards.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `clampCutoff` | `(cutoffDay: number, year: number, month: number) => ISODate` (29–31 → last day of a shorter month) | CC-1 |
| `statementFor` | `(card: Card, chargedOn: ISODate) => { cutoffOn: ISODate }` | CC-1 |
| `expandChargeOccurrences` | `(charge: CardChargePlan) => ChargeOccurrence[]` (one per installment/repeat month) | CC-2, CC-3 |
| `statementStatus` | `(card: Card, cutoffOn: ISODate, today: ISODate) => 'billed' \| 'building_up'` | CC-6 |
| `cardBudgetRemaining` | `(budgetItem: BudgetItem, occurrences: ChargeOccurrence[], payrollMoved: boolean) => { remaining: Money; overBudgetAllowed: boolean }` | PB-6, CC-5 |

## `allocation.ts`

| Function | Signature | Rule IDs |
| --- | --- | --- |
| `allocate` | `(occurrence: ChargeOccurrence, source: PaySource, sourceBalance: Money) => AllocationResult` (refuses if `sourceBalance < occurrence.amount`) | CC-4, CC-7 |
| `canMarkStatementPaid` | `(occurrences: ChargeOccurrence[]) => { ok: true } \| { ok: false; reason: 'unallocated' \| 'awaiting_payroll' }` | CC-8 |
| `planMarkPaid` | `(cardId: string, cutoffOn: ISODate, occurrences: ChargeOccurrence[]) => LedgerWriteBatch` (debits For CC Payment only for the allocated amount) | CC-9 |

## Testing contract

Every row above gets at least one Vitest file under `tests/engine/<module>.test.ts` named after its rule IDs, written and failing before the function exists (constitution IX). `tests/answer-key/2026-09.test.ts` calls `ledger.ts` and `payroll.ts`/`cards.ts` functions against the anonymised September 2026 fixture and asserts balances to the centavo (SC-001).
