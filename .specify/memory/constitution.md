# Sobie Constitution

Sobie is an envelope budgeting web app (PWA) for phone and desktop that replaces the owner's accounts spreadsheet. These principles override any feature spec, plan or task. An agent that cannot meet one stops and asks.

## Core Principles

### I. Money is whole minor units (NON-NEGOTIABLE)
Every amount is an integer in its currency's smallest unit (centavos, cents, yen). Floating point is never used for money. Rounding happens once, at conversion, using half-up rounding to the currency's decimals (0 to 3, set per currency).

### II. Balances come from the ledger
Every balance (account, envelope, card, statement, budget usage) is computed as the sum of ledger transactions. No stored balance may drift from them. Caches are allowed only if rebuilt from the ledger and verified by tests.

### III. History locks after one month
A transaction more than one month past its own date moves into archived history that cannot be edited or deleted. Corrections are new transactions.

### IV. Money never moves unconfirmed
Moving a payroll to actual, rollover, allocating, paying a statement and deleting all ask first. Undo is offered only right after the action, from its toast.

### V. Only allocated money pays
A statement can be marked paid only when every charge on it is allocated and the money is in the bank. A card budget already in the bank cannot be overspent; shortfalls are covered from an envelope. A budget not yet in the bank may go over with a warning.

### VI. A budget in the bank is locked
Once a payroll is moved to actual, its budget items cannot change.

### VII. Time is stored in UTC
All timestamps are stored in UTC and shown in the user's chosen time zone (default Asia/Manila). Calendar dates (paydays, cut-offs) keep the date the user set; the user changes them when they move. A cut-off on the 29th to 31st falls on the last day of a shorter month.

### VIII. Every record belongs to a household
v1 gives each Google user one private household. All tables carry `household_id` and row-level security limits every query to the caller's household, so shared households can be added later without a data migration.

### IX. Test-first against the answer key (NON-NEGOTIABLE)
Every business rule (IDs SP-, EN-, PB-, CC-, AC- in the spec) has unit tests written before its code. The September 2026 answer key from the owner's spreadsheet must reproduce its balances to the centavo before any money rule merges.

## Technology and Constraints

- Next.js (App Router) + React + TypeScript, installable as a PWA; Tailwind theme (Fredoka for numbers and headings, Inter for text), color palette as currently approved by the owner (Blush & Lavender as of 2027-01-02 - see `specs/003-blush-lavender-retheme/`).
- Supabase: Postgres, Google sign-in only, row-level security. Separate dev and prod projects.
- Hosting: Vercel. Online only in v1.
- Tests: Vitest (unit and answer key), Playwright (end-to-end), run in CI on every pull request.
- The owner's spreadsheet and any real financial data never enter the repository. Answer-key fixtures are anonymised before they are committed.

## Development Workflow

- Spec Kit flow: spec → plan → tasks → implement, each approved by the owner before the next step.
- One small task per branch and pull request; CI must pass; the owner approves every merge.
- A reviewer checks each pull request against the spec rule IDs it cites and against the prototype's screens.
- A spec change goes back through the spec and is re-approved before code changes.

## Governance

This constitution supersedes all other practices. Amendments need the owner's approval, a note in the spec's decision log, and a version bump below. Every pull request states which principles and rule IDs it touches.

### Amendment log

- **2027-01-01**: dropped the "cream background, gold actions" color call-out from Technology and
  Constraints (kept Fredoka/Inter typography) - the owner approved moving to the Sage & Honey
  palette (`specs/002-sage-honey-retheme/`), and the old line would have been flatly wrong once
  that feature ships.
- **2027-01-02**: updated the Technology and Constraints color-palette reference from Sage & Honey
  to Blush & Lavender (`specs/003-blush-lavender-retheme/`) - the owner found Sage & Honey read too
  close to the app's old amber/green scheme once it shipped to staging, and approved a new blended
  palette in its place.

**Version**: 1.2.0 | **Ratified**: 2026-12-30 | **Last Amended**: 2027-01-02
