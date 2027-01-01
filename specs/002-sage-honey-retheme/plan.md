# Implementation Plan: Sage & Honey palette retheme

**Branch**: `002-sage-honey-retheme` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Replace every hardcoded hex color in the app's source - `app/globals.css`'s underused `@theme`
token block, and the ~20 files that duplicate those same colors as their own inline hex instead
of consuming the tokens - with the "Sage & Honey" palette the owner chose from the design
exploration artifact, keeping the same color *names*/semantics (section colors, money-in/out,
borders, text) so no behavior or stored data changes - only what hex each role resolves to.

## Technical Context

**Language/Version**: TypeScript, Next.js (App Router), React

**Primary Dependencies**: None new - `app/globals.css` already defines a Tailwind v4 `@theme`
token block (`--color-cream`, `--color-gold`, `--color-cat-*`, etc.), but only 2 of ~40 screens
(`sign-in`, the `/` redirect page) actually consume it via `className`; everywhere else re-declares
the same colors as its own hardcoded hex in an inline `style={{...}}` object. This feature updates
the token block *and* every inline duplicate, rather than assuming the tokens alone cover it.

**Storage**: N/A for this feature - `budget_sections`/`envelope_groups` keep storing color by
*name* (e.g. "Green", "Indigo"); only `lib/budget-colors.ts`'s name-to-hex mapping used by the UI
changes, not the database

**Testing**: Vitest (unchanged - no business logic touched), Playwright (existing visual-regression
baselines in `tests/e2e/shell.spec.ts-snapshots/` must be regenerated for the new palette)

**Target Platform**: Same PWA (phone + desktop browsers)

**Project Type**: Web application (existing Next.js app, no new project)

**Performance Goals**: N/A - pure color-value substitution, no new runtime work

**Constraints**: Must preserve WCAG AA contrast (>=4.5:1) for money-figure text against its
background; must not change the tilted-envelope app icon mark's shape (T125) or any money-handling
logic

**Scale/Scope**: `app/globals.css`'s `@theme` block, plus ~20 more files that carry their own
hardcoded hex duplicates of those same tokens today (confirmed via repo-wide search):
`components/money/styles.ts` (the shared `cardStyle`/`inputStyle`/`labelStyle`/button styles),
`lib/budget-colors.ts` (the 8 named section colors), `components/spend/SpendHero.tsx` (mascot),
`components/shell/{AppShell,FormSheet,Nav,Toast,offline-banner}.tsx`, `components/cards/{CoverageLegend,StatementRow}.tsx`,
`components/more/{history-list,recent-spending}.tsx`, `components/account/delete-account-sheet.tsx`,
`components/shared/combobox.tsx`, `components/budget/BudgetBoard.tsx`, `components/money/EnvelopesView.tsx`,
`components/spend/rollover-sheet.tsx`, `app/layout.tsx`, `public/manifest.json`

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Conflict found**: the constitution's "Technology and Constraints" section currently reads
*"Tailwind theme copied from the prototype (cream background, gold actions, Fredoka for numbers
and headings, Inter for text)"* - locking the app's colors to the prototype's cream/gold scheme.
This feature replaces that scheme, which the constitution's own preamble says overrides any spec,
plan or task unless amended.

**Resolution**: the owner requested this retheme directly and explicitly in this conversation
(picking "Sage & Honey" from a design review, then asking for the full spec/plan/tasks/implement
flow) - this is the owner approval the Governance section requires for an amendment. As part of
this plan, `.specify/memory/constitution.md`'s Technology line is amended to drop the specific
cream/gold color call-out (keeping Fredoka/Inter typography, which is unaffected), with a version
bump and a dated note, before implementation proceeds. No other principle (money-as-integer,
ledger-sourced balances, history lock, confirmed moves, allocation order, budget lock, UTC storage,
household isolation, test-first) is touched - this is a visual-only change.

Gate: PASS, conditional on the constitution amendment landing as part of this feature's first task.

## Project Structure

### Documentation (this feature)

```text
specs/002-sage-honey-retheme/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md         # Phase 1 output (/speckit-plan command) - not applicable, omitted
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command) - not applicable, omitted
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
.specify/memory/constitution.md   # amended: drop the cream/gold color call-out (keep typography)
lib/budget-colors.ts              # the 8 named section colors' hex values
components/money/styles.ts        # shared card/input/label/button styles
components/spend/SpendHero.tsx    # mascot colors
components/shell/                 # AppShell, FormSheet, Nav, Toast, offline-banner
components/cards/                 # CoverageLegend, StatementRow
components/more/                  # history-list, recent-spending
components/account/               # delete-account-sheet
components/shared/                # combobox
components/budget/BudgetBoard.tsx # section-color swatch map
components/money/EnvelopesView.tsx
components/spend/rollover-sheet.tsx
app/layout.tsx                    # metadata theme color
public/manifest.json              # PWA theme_color/background_color
tests/e2e/shell.spec.ts-snapshots/ # regenerated after the retheme
```

**Structure Decision**: No new files or directories - this feature edits `app/globals.css`'s
`@theme` token block plus every file that duplicates those tokens as its own inline hex, then
regenerates the visual-regression baselines.

## Complexity Tracking

Not applicable - the one Constitution Check conflict (the prototype-locked cream/gold color
call-out) is resolved above via an owner-approved amendment, not a justified exception.
