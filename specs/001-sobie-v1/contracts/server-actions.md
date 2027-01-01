# Contract: Server Actions (`lib/actions/*`)

**Status**: Phase 1 output. Server Actions are the single mutation boundary from the UI (research.md §4). Each action: validates input with Zod, reads the rows it needs, calls the matching `lib/engine` function (see `engine-api.md`) to check/compute, then writes via the Supabase server client inside a transaction. Every action returns `{ ok: true; ... } | { ok: false; reason: string }` — never throws for an expected refusal (locked history, over budget, unallocated statement, etc.), so the UI can show the exact constitution/spec-worded refusal.

Money fields in inputs/outputs are minor units (`amountMinor: number`) plus a `currency` code where the currency isn't already implied by the account/envelope.

## Money / envelopes (US1)

| Action | Input (Zod shape) | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `createAccount` | `{ bankId, name, currency, liquidity }` | `{ ok, account }` | currency unknown | EN-3, EN-5 |
| `createEnvelope` | `{ groupId, name, kind, startsOn? }` | `{ ok, envelope }` | — | SP-2 |
| `moveBetweenEnvelopes` | `{ fromEnvelopeId, toEnvelopeId, accountId, amountMinor }` | `{ ok, transactionIds }` | insufficient balance | EN-2, IV |
| `deleteCurrency` | `{ currencyCode }` | `{ ok }` | is base currency / used by an account | EN-4 |

## Spend (US2)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `logSpend` | `{ envelopeId, accountId, amountMinor, occurredAt, categoryId?, description? }` | `{ ok, transactionId }` (toast carries an undo token, server-side valid ~10 s) | envelope/account locked by history rule if `occurredAt` backdated past one month | SP-5, III, IV |
| `addMoney` | `{ envelopeId, accountId, amountMinor, occurredAt, description? }` | `{ ok, transactionId }` | same as above | SP-6, IV |
| `undoTransaction` | `{ transactionId }` | `{ ok }` | token expired, or transaction now outside the undo window | IV |
| `previewRollover` | `{ periodId }` | `{ ok, plan: RolloverPlan }` (read-only; calls `rollover.planRollover`) | — | SP-4 |
| `confirmRollover` | `{ periodId, plan: RolloverPlan }` (the exact previewed plan, re-validated server-side before writing) | `{ ok, transferIds }` | plan stale vs. current balances | SP-3, SP-4, IV |

## Payroll budget (US3)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `upsertBudgetItem` | `{ payrollId, sectionId, name, amountMinor, targetKind, targetEnvelopeId?, accountId? }` | `{ ok, itemId }` | payroll `movedAt` set | PB-1, PB-4, VI |
| `reorderSections` | `{ payrollId, sectionIdsInOrder }` | `{ ok }` | — | PB-1 |
| `changePayrollDate` | `{ payrollId, newDate }` | `{ ok }` | payroll already moved (date is then fixed) | PB-5 |
| `moveToActual` | `{ payrollId, leftoverEnvelopeId }` | `{ ok, transferChecklist: Transfer[] }` (writes envelope fills, sets `movedAt`) | already moved; income − items leftover negative | PB-2, PB-3, PB-4, IV |
| `tickTransfer` | `{ transferId }` | `{ ok }` | — | PB-3 |
| `undoMoveToActual` | `{ payrollId }` | `{ ok }` (reverses every envelope fill and clears `movedAt`) | window expired | PB-3, PB-4, IV |

## Future spendable (US6)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `releaseFutureSpendable` | `{ envelopeId, occurredOn, lines: { accountId, amountMinor, toAccountId }[] }` (one line per source account being released this time, each independently amount- and destination-routable; `toAccountId` defaults to `accountId` client-side) | `{ ok }` (writes one linked transaction pair per line, dated `occurredOn`) | a line's `amountMinor` exceeds that account's current balance in the envelope | FS-2 |

## Cards (US4)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `createCard` | `{ bankId, name, cutoffDay, dueOffsetDays }` | `{ ok, card }` | — | CC-1 |
| `addCardCharge` | `{ cardId, chargedOn, amountMinor, description, categoryId?, paySource, sourceEnvelopeId?, budgetItemId?, installments?, repeatMonthly? }` (`budgetItemId` required when `paySource === 'card_budget'`) | `{ ok, chargeId }` | `paySource: 'card_budget'` against a moved (in-the-bank) budget with insufficient remaining | CC-1..5 |
| `allocateCharge` | `{ chargeId, occurrenceIndex, paySource, sourceEnvelopeId? or budgetItemId? }` | `{ ok }` | insufficient balance at source | CC-7 |
| `undoAllocateCharge` | `{ chargeId, occurrenceIndex }` | `{ ok }` | window expired | CC-7, IV |
| `markStatementPaid` | `{ cardId, cutoffOn }` | `{ ok, transactionIds }` | any occurrence unallocated or awaiting payroll | CC-8, CC-9, IV |
| `undoStatementPayment` | `{ cardId, cutoffOn }` | `{ ok }` | window expired | IV |

## Account (US5)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `updateProfile` | `{ displayName?, timeZone? }` | `{ ok }` | — | AC-2 |
| `requestImport` | `{ file: File }` (parsed client-side first; this posts normalised rows) | `{ ok, imported: number }` | never runs automatically — only ever user-initiated | AC-4 |
| `deleteAccount` | `{ confirm: true }` | `{ ok, deletedAt }` | — | AC-5, IV |
| `cancelDelete` *(implicit — any sign-in within 30 days calls this)* | `{}` | `{ ok, restored: true }` | grace period expired (>30 days) | AC-5 |

## Categories (cross-cutting)

| Action | Input | Output | Refusals | Rule IDs |
| --- | --- | --- | --- | --- |
| `createCategory` | `{ name, icon? }` | `{ ok, category }` (returns the existing category, not a duplicate, when `name` already matches one without regard to case or surrounding spaces) | — | UX-2 |

## Shared conventions

- Every money-moving action in this file is itself the "confirm" step referenced by constitution IV; screens that show a confirm step (rollover, move to actual, mark as paid, delete account) call a `preview*`/dry-run read first and only call the mutating action after the user confirms.
- Undo is implemented as a second, time-boxed server action (`undoTransaction`, `undoStatementPayment`, `undoAllocateCharge`, `undoMoveToActual`) rather than a client-side-only toast, so undo still works if the user navigates away and back within the toast's window. A dedicated undo action is used wherever the original action has a side effect beyond a plain ledger write (clearing `payrolls.moved_at`, reverting a `charge_allocations` row to unallocated) that `undoTransaction` alone can't reverse.
