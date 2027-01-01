# Feature Specification: Sobie v1

**Feature Branch**: `001-sobie-v1`

**Created**: 2026-12-30

**Status**: Approved (2026-12-30)

**Input**: The approved Sobie spec pack v1 (Claude Doc), the clickable prototype (Design artifact "Envelope budget app prototype"), and the owner's accounts spreadsheet (accounts-v2-2026.xlsx, kept outside this repo).

Sobie is an envelope budgeting web app (PWA) for phone and desktop. v1 covers one person's private budget: envelopes held across bank accounts, a per-day spendable allowance, payroll budgets, and credit cards with statements, installments and allocation.

## Scope

| Area | In v1 | Later |
| --- | --- | --- |
| Envelopes | Envelopes holding money in several accounts, pending (future) envelopes, moves between envelopes, per-day allowance and projection for spendable envelopes, a recent-spending digest on the History screen | Spending patterns |
| Payroll budget | Payroll dates, income, budget items, sections, leftover to a spendable, move to actual, transfers checklist, budget lock, rollover with confirm screen | |
| Future spendable | Budget items that stage payroll money in a Future Spendable envelope with a planned release date, a manual Release action the owner uses once they've moved the matching money themselves, and a spendable forecast that looks ahead to the planned release | |
| Cards | Charges, installments, monthly repeats, Decide later, statements (billed + building up), allocate, mark as paid, per-payroll card budget, CSV export | Advance payments for installments |
| Money | Accounts and funds views, multiple currencies with your own rates | Fetched exchange rates |
| Account | Google sign-in, display name, time zone, export, optional import, sign out, delete account (30-day grace) | Shared household budgets with roles |

New budgets start empty. Importing the spreadsheet is available but never required.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Accounts, envelopes and the ledger (Priority: P1)

As the owner, I set up my banks, accounts (each in a currency) and envelopes, and every peso I record lands in an envelope inside a specific account, so my envelope totals always match my bank balances.

**Why this priority**: Every other feature reads balances from the ledger. Without it nothing else can be correct.

**Independent Test**: Create accounts and envelopes, record money in and out, and check the Accounts and Envelopes tabs' totals and each envelope's per-account amounts. Run the September 2026 answer key and compare balances to the centavo.

**Acceptance Scenarios**:

1. **Given** Emergency holds ₱25,000 in BDO Optimum and ₱40,000 in BPI, **When** I open Envelopes, **Then** Emergency shows ₱65,000.00 with both accounts listed (EN-1).
2. **Given** a JPY account with 0 decimals and a rate of ₱0.39, **When** it holds ¥12,000, **Then** it shows ¥12,000 and counts ₱4,680.00 in peso totals (EN-3).
3. **Given** the September 2026 fixtures, **When** the engine replays them, **Then** every account and envelope balance equals the spreadsheet's month-end figure.

---

### User Story 2 - Spend from spendable envelopes (Priority: P2)

As the owner, I see how much I can spend per day, log spending from an envelope and account, add money, and roll leftovers over at each split date after confirming.

**Why this priority**: Daily use; it is the app's home screen.

**Independent Test**: With spendable envelopes set up, log spending and adding money, check the per-day figure and mood, then run a rollover and confirm the carried-over amounts.

**Acceptance Scenarios**:

1. **Given** Daily ₱1,650 and Dining ₱750 with 3 days left, **When** I open Envelopes, **Then** it shows ₱800.00/day (SP-1).
2. **Given** I spend ₱240 from Daily in GCash, **When** I save, **Then** Daily and GCash each drop by ₱240 and the toast offers Undo (SP-5).
3. **Given** a Dec 30 payroll and the next on Jan 15, **When** periods are built, **Then** they split into Dec 30–31 and Jan 1–14 and December's leftover carries into January (SP-3).

---

### User Story 3 - Payroll budget (Priority: P3)

As the owner, I budget each payroll: income, items in sections, leftover to a spendable, then move it to actual, tick off the bank transfers, and the budget locks.

**Why this priority**: Fills the envelopes each payday; needed before card budgets work.

**Independent Test**: Budget a payroll, move it to actual, verify envelope balances and the transfer list, then try to edit a locked item.

**Acceptance Scenarios**:

1. **Given** ₱90,000 income and ₱51,471 allocated, **When** I move to actual, **Then** ₱38,529 goes to the chosen spendable (PB-2).
2. **Given** a moved payroll, **When** I edit an item amount, **Then** the change is refused (PB-4).

---

### User Story 4 - Credit cards (Priority: P4)

As the owner, I record card charges (one time, monthly, installments, or Decide later), see each card's billed and building-up statements, allocate unallocated charges, and mark statements paid from For CC Payment.

**Why this priority**: Replaces the largest part of the spreadsheet, but depends on envelopes and payroll budgets.

**Independent Test**: Add charges across cut-offs, check statement membership, allocate, and mark paid; verify For CC Payment and undo.

**Acceptance Scenarios**:

1. **Given** Miles+ cuts off on the 18th, **When** I add a charge on Dec 20, **Then** it lands on the Jan 18 statement (CC-1).
2. **Given** a ₱15,000 phone in 6 installments bought Dec 1, **When** statements build, **Then** ₱2,500 bills on Dec 18, Jan 18 … May 18 (CC-2).
3. **Given** a statement with ₱2,500 not allocated, **When** I view it, **Then** Mark as paid is blocked and shows Allocate first (CC-8).
4. **Given** no cards exist yet, **When** I add a card with a name, bank, cut-off day and due days, **Then** it appears in Cards and I can log a charge to it; with no bank yet, adding a card instead tells me to add one first (CC-1).

---

### User Story 5 - Account (Priority: P5)

As a new user, I sign in with Google, get a private empty budget, set my name and time zone, export my data, and can delete my account with a 30-day grace period.

**Why this priority**: Needed to let other households use Sobie; simple once the data model is household-scoped.

**Independent Test**: Sign in with a new Google account, confirm empty data and the setup guide, change time zone, export, delete and sign back in within 30 days.

**Acceptance Scenarios**:

1. **Given** a new Google user, **When** they sign in, **Then** they land on the setup guide with an empty private household (AC-1).
2. **Given** a deleted account, **When** the user signs in on day 10, **Then** everything is restored; after day 30 they start fresh (AC-5).
3. **Given** a returning user who already has at least one bank set up, **When** they sign in, **Then** they land on Envelopes, the app's home screen (AC-1).

### User Story 6 - Future Spendable envelopes (Priority: P3)

As the owner, a budget item can target a Future Spendable envelope instead of a spendable directly, so a payroll's planned allocations don't all land in a spendable envelope at once; each amount staged there has a planned release date that the spendable forecast looks ahead to, and I release it myself - once I've actually moved the matching money between my own bank accounts - rather than having the app move it on a fixed schedule.

**Why this priority**: Extends payroll budgeting (P3) with how a monthly payroll's money actually gets staged; the daily forecast (P2) needs to see it coming.

**Independent Test**: Move a payroll to actual with a budget item targeting a Future Spendable envelope, confirm the money lands there and not in its eventual spendable; check the forecast sees the planned release before it happens; release it by hand (on a date of my choosing, to whichever accounts I pick) and confirm it moves into the target spendable accordingly.

**Acceptance Scenarios**:

1. **Given** a payroll moved to actual with ₱7,500 budgeted to a Future Spendable envelope with a planned release into Daily after 15 days, **When** I check Daily right after moving to actual, **Then** Daily is unchanged and the Future Spendable envelope holds ₱7,500 (FS-1).
2. **Given** ₱7,500 sitting in a Future Spendable envelope across two accounts (₱5,000 BDO, ₱2,500 GCash) with nothing released yet, **When** I open its Release sheet, pick a transfer date, and route each account's balance to a target account in Daily (BDO to BDO, GCash to a different account), **Then** each account's balance leaves Future Spendable and lands in the account I chose in Daily, dated as I chose (FS-2).
3. **Given** ₱7,500 sitting in Future Spendable with a planned release in 10 days, **When** I open Envelopes before releasing it, **Then** the forecast for the period its planned release date falls in includes that ₱7,500, net of anything already earmarked in that period's not-yet-moved budget, while today's per-day figure is unaffected (FS-3).

### Edge Cases

- A cut-off on the 29th to 31st in a shorter month falls on the month's last day (CC-1).
- A payroll date moved by the user changes its availability and card coverage (PB-5).
- Going over a card budget not yet in the bank saves with a warning; over a moved budget is refused (CC-5).
- Editing or deleting a transaction more than one month past its date is refused (constitution III).
- Deleting a currency that is the base or still used by an account is refused (EN-4).
- A new household starts with no currencies; the Setup guide offers adding one before an account can be created, since an account needs an existing currency to reference (EN-3).
- Adding money (SP-6) can target any envelope, fund included, not only a spendable one, so a fund envelope can be seeded with its first balance with nothing to move from yet (EN-1).
- The Envelopes screen's "move between envelopes" is available with no payroll set up; it only needs an envelope with a balance and another envelope in the same account (EN-2).
- An envelope row's Move icon disables whichever of its two tabs doesn't apply - "Between accounts" needs the envelope to hold money in at least two accounts, "To envelope" needs at least one other envelope - and opens on the other tab when one is disabled (EN-6).
- An envelope row's Add money/Add expense sheet titles itself by the active tab (e.g. "Add money · Emergency" vs. "Add expense · Emergency") and colours that tab green for money in, the form's usual dark for money out, so toggling between them doesn't just move which tab is filled (SP-5, SP-6).
- Offline: screens say the app is offline and block saves.
- A dropdown for picking an existing item (card, envelope, account, category, bank, budget item) with no text typed shows every option; typed text that matches nothing shows no options (UX-1).
- Typing a category name that already exists, compared without regard to case or surrounding spaces, picks the existing category instead of creating a duplicate (UX-2).
- A budget item can target a Future Spendable envelope only once that envelope already names its release target spendable envelope (FS-1).

## Requirements *(mandatory)*

### Functional Requirements

Rule IDs are cited by tests and commits. Each has an acceptance check a test must prove.

#### Spend and spendable envelopes

| ID | Rule | Acceptance check |
| --- | --- | --- |
| SP-1 | Spendable per day = spendable cash now ÷ days left in the current period. | Daily ₱1,650 + Dining ₱750 with 3 days left shows ₱800.00/day. |
| SP-2 | Pending envelopes (start date in the future) are not counted until their start date. | An envelope starting Dec 24 adds nothing on Dec 21 and counts on Dec 24. |
| SP-3 | Spending periods run from one payroll date to the next. When the next payroll is more than 15 days away, the money splits: payroll date to month end, then month start to the next payroll. What is left at each split carries over. | A Dec 30 payroll with the next on Jan 15 splits into Dec 30–31 and Jan 1–14; December's leftover is added to January's allowance. |
| SP-4 | Rollover shows every move and bank transfer and runs only after you confirm. | Cancelling the confirm screen changes no balance. |
| SP-5 | Logging spending takes the amount from the chosen envelope and account. | Spending ₱240 from Daily in GCash lowers both Daily and GCash by ₱240. |
| SP-6 | Adding money puts it into a chosen envelope and account. | Adding ₱500 to Daily in Wallet raises both by ₱500. |
| SP-7 | The mood shown follows the per-day allowance against your low threshold. | Per day below the threshold shows the worried mascot and an alert chip. |

#### Envelopes and money

| ID | Rule | Acceptance check |
| --- | --- | --- |
| EN-1 | An envelope holds money in one or more accounts; its total is the sum per account, converted to pesos. | Emergency with BDO Optimum ₱25,000 and BPI ₱40,000 totals ₱65,000. |
| EN-2 | Moving money between envelopes keeps each account's total unchanged unless a bank transfer is recorded. | Moving ₱1,000 from Savings to Travel in the same account changes no account total. |
| EN-3 | Each currency has a symbol, a rate to pesos you type in, and 0 to 3 decimals. | A JPY account with 0 decimals shows ¥12,000 and converts at your rate. |
| EN-4 | The base currency and any currency used by an account cannot be deleted. | Deleting PHP or a used USD is refused with a reason. |
| EN-5 | The Accounts tab lists accounts by bank and the Envelopes tab lists funds by envelope group, totalled in pesos. | Liquid, long-term and invested totals equal the sum of their accounts. |
| EN-6 | Moving money between two accounts within the same envelope keeps the envelope's total unchanged; both accounts must share a currency. | Moving ₱1,000 from Wallet to GCash within Daily changes no envelope total; a PHP-to-USD move is refused. |

#### Payroll budget

| ID | Rule | Acceptance check |
| --- | --- | --- |
| PB-1 | Each payroll has a date, income lines and budget items in sections you can rename and reorder. | Reordering sections persists after reload. |
| PB-2 | Leftover = income − items; it goes to the chosen spendable when you move to actual. | ₱90,000 income with ₱51,471 allocated sends ₱38,529 to Daily. |
| PB-3 | Moving to actual fills each envelope and lists the bank transfers to tick off. | After moving, every item's envelope holds its amount and the transfer list shows per account. |
| PB-4 | Once moved, a payroll's budget items are locked. | Editing an amount on a moved payroll is refused. |
| PB-5 | A payroll's date can be changed by you when payday moves. | Changing Dec 30 to Dec 29 moves its availability and card coverage. |
| PB-6 | Card bill items form the payroll's card budget, shared by all cards, covering charges up to each card's next cut-off. | Dec 15's budget covers charges until each card's first cut-off after Dec 15. |

#### Future spendable

| ID | Rule | Acceptance check |
| --- | --- | --- |
| FS-1 | A budget item can target a Future Spendable envelope instead of a spendable; moving to actual (PB-3) fills it the same way as any other target, without touching its eventual spendable destination. A Future Spendable envelope names the spendable envelope it plans to release into and a release offset in days from the triggering payroll date (default 15), which only sets the planned release date the forecast (FS-3) looks ahead to - it does not move anything by itself. | Moving to actual with ₱7,500 budgeted to a Future Spendable envelope leaves the target spendable unchanged and the Future Spendable envelope holds ₱7,500, planned to release in 15 days. |
| FS-2 | Release is manual, from a Release sheet on the Future Spendable envelope: one line per account currently holding a balance there, each with its own target-account picker (defaulting to the same account) and a shared, editable transfer date (defaulting to today) for the resulting entries - so releasing can be split across several target accounts in one action, and recorded earlier or later than the planned release date to match when the owner actually moved the matching money between their own bank accounts. | ₱7,500 split ₱5,000 BDO / ₱2,500 GCash releases into Daily with BDO routed to BDO and GCash routed to a different account, dated to whatever transfer date the owner picks. |
| FS-3 | The spendable forecast (SP-1) looks ahead one period at a time: a period's projected daily rate adds any Future Spendable money with a planned release date inside it and not yet manually released, net of amounts already earmarked in that period's own not-yet-moved payroll budget; the current period's rate is unaffected by money not yet released. | ₱7,500 not yet released doesn't change today's per-day figure, but the period its planned release date falls in shows a higher projected per-day rate. |

#### Cards

| ID | Rule | Acceptance check |
| --- | --- | --- |
| CC-1 | A charge belongs to the statement of the card's first cut-off on or after its date. A cut-off on the 29th to 31st falls on the last day of a shorter month. | A Miles+ charge on Dec 20 with an 18th cut-off lands on the Jan 18 statement; a 31st cut-off falls on Feb 28, 2027. |
| CC-2 | An installment of n months bills amount ÷ n on each of the next n cut-offs. | A ₱15,000 phone in 6 bills ₱2,500 on Dec 18, Jan 18 … May 18. |
| CC-3 | A monthly repeat creates a charge on the same day each month. | Netflix on Dec 5 repeats on Jan 5. |
| CC-4 | A charge is paid from an envelope, a card budget, outside money, or Decide later. | Decide later shows as not allocated on its statement. |
| CC-5 | A card budget already in the bank cannot be overspent; the charge must use an envelope. A budget not yet in the bank can go over, with a warning. | ₱4,000 against ₱3,101 left in a moved budget is refused; going over a Dec 30 budget saves with a warning. |
| CC-6 | A statement is billed after its cut-off and building up before it; a card can have both. | Miles+ shows Dec 18 billed and Jan 18 building up at once. |
| CC-7 | Allocate assigns chosen not-allocated charges to an envelope or card budget with enough money. | Allocating ₱999 from Grocery moves ₱999 into For CC Payment; the rest stays not allocated. |
| CC-8 | Mark as paid is blocked while anything is not allocated or waits on a payroll. | A statement with ₱2,500 not allocated shows Allocate first. |
| CC-9 | Marking paid takes the allocated amount from For CC Payment and can be undone. | Paying ₱3,200 lowers For CC Payment by ₱3,200; undo restores it. |
| CC-10 | A statement's charges export to CSV as date, description, amount and total. | The file opens with one row per charge and a total row. |

#### Account

| ID | Rule | Acceptance check |
| --- | --- | --- |
| AC-1 | Sign-in is Google only; a first sign-in creates a private household. A household with no banks yet lands on the setup guide; everyone else lands on Envelopes, the app's home screen. | A new Google user lands on the setup guide with empty data; a returning user lands on Envelopes. |
| AC-2 | You can change your display name and time zone; email comes from Google. | Switching to Asia/Tokyo shows dates in Tokyo time; stored dates are unchanged. |
| AC-3 | Export everything gives one CSV of all transactions. | Row count equals ledger transactions. |
| AC-4 | Import from the spreadsheet is optional and never runs by itself. | A new account starts empty. |
| AC-5 | Deleting the account, after a confirm, hides the household at once and removes all its data after a 30-day grace period; signing in during that time cancels the delete. | Signing in on day 10 restores everything; signing in after day 30 starts fresh. |

#### Interaction

| ID | Rule | Acceptance check |
| --- | --- | --- |
| UX-1 | Every dropdown for picking an existing item (card, envelope, account, category, bank, budget item) lets you type to filter its options instead of only choosing from the full list. | Typing "mil" in the Card field on Add card charge narrows the list to Miles+. |
| UX-2 | The category field lets you type a name that doesn't exist yet and create it when you save, instead of requiring it to exist first. | Typing "Groceries" when no such category exists offers to create it; saving the transaction creates it once and tags the transaction with it. |

### Key Entities

- **Household**: owns every record; one per Google user in v1.
- **Account**: a bank account with a currency and a type (liquid, long-term, invested).
- **Currency**: code, symbol, user-entered rate to pesos, decimals 0–3.
- **Envelope**: spendable, fund, or advance budget (names the spendable envelope it releases into and a release offset in days from the triggering payroll date), optionally pending until a start date; its money is keyed by (envelope, account).
- **Payroll**: a date and income lines; locked once moved to actual.
- **Budget item**: belongs to a payroll section; targets an envelope, a card bill (card budget) or a spendable.
- **Credit card**: cut-off day and due offset.
- **Statement**: one per card per cut-off; billed or building up.
- **Category**: a name and icon tagged on a transaction or card charge; created from a category field on the fly (UX-2).
- **Ledger transaction**: integer minor units, UTC timestamp, envelope + account or card charge, optional statement, archived after one month.

## UI

The prototype is the visual reference. Below 900 px wide navigation is a bottom bar (Cards · Budget · Accounts · Envelopes · More); at 900 px and above it is a dark sidebar. T103 split the prototype's single combined Money tab into Accounts and a fund-envelopes tab (named "Envelopes" by T103, renamed "Stash" by T104, renamed back to "Envelopes" by T109 once it grew to cover every envelope kind, not just funds), so that tab and its icon are a deviation from the prototype rather than a copy of it; T114 retired the prototype's own Spend tab once T110-T113 had moved everything it held onto Envelopes, Budget and History, making Envelopes the app's home screen in its place - everything else still matches. All amounts show the currency's decimals. Every action that moves money shows a toast with Undo.

| Screen | Holds | Main actions |
| --- | --- | --- |
| Sign in | Logo, Continue with Google | Sign in |
| Cards | Rust hero (Paid from / By pay account, payroll Left or Used), statements to pay, building up, charges with card filter, colour legend behind an i button | Add card charge, allocate, mark as paid, charges table, export CSV |
| Budget | Payroll switcher, income, sections with items, leftover bar, transfers checklist, a rollover confirm screen when a spending period just ended | Edit amounts, add item, reorder sections, move to actual, roll over, add payday (when none is set yet) |
| Accounts | Totals by liquidity, accounts grouped by bank | Add bank, add account |
| Envelopes | Totals by liquidity and fund group, per-day spendable hero with mood mascot and projection below it, a Spendable section above the fund groups listing every spendable envelope, then funds grouped by envelope group; every envelope row (spendable or fund) shows its per-account balances as plain subtotal lines and the same four action icons | Add money (with description), add expense (with category and description), move (between the envelope's own accounts, or to another envelope), view transactions - all four scoped to the row's own envelope, plus the screen-wide add money, add expense and move between envelopes, add payday (when none is set yet) |
| More | History (a recent-spending digest by day above the full searchable list), Installments, Setup, Account | Search history, edit settings, currencies, export, sign out, delete account |
| Forms (sheets) | Pop-up forms that slide up over the screen (centred dialogs on wide screens): card charge, allocate, budget item, explain, rollover | Save, delete, undo by toast |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The September 2026 answer key reproduces every account and envelope month-end balance to the centavo.
- **SC-002**: Every rule ID above has at least one passing automated test.
- **SC-003**: Logging a spend takes no more than 3 taps after opening the form on a phone.
- **SC-004**: Each screen's main actions pass Playwright end-to-end tests on a 390 px phone and a 1280 px desktop viewport.

## Assumptions

- One person per household in v1; sharing comes later.
- Online only; installable as a PWA.
- Payday and cut-off dates are set by the user, not computed from bank holidays.
- Supabase Free plan to start, with dev and prod projects.
