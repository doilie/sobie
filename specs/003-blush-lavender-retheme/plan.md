# Implementation Plan: Blush & Lavender palette retheme

**Branch**: `003-blush-lavender-retheme` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the
execution workflow.

## Summary

Replace every hardcoded hex color in the app's source - `app/globals.css`'s `@theme` token block,
and the ~20 files that duplicate those same colors as their own inline hex - from the currently-
live Sage & Honey palette to the new "Blush & Lavender" palette the owner requested (a blend of the
design exploration artifact's "Soft Mint & Blush" and "Lavender Peach" directions), keeping the
same color *names*/semantics (section colors, money-in/out, borders, text) so no behavior or stored
data changes - only what hex each role resolves to, for the second time.

## Technical Context

**Language/Version**: TypeScript, Next.js (App Router), React

**Primary Dependencies**: None new - same `app/globals.css` `@theme` token block and the same set
of files that duplicate those colors as inline hex, already touched once for Sage & Honey.

**Storage**: N/A for this feature - `budget_sections`/`envelope_groups` keep storing color by
*name* (e.g. "Green", "Indigo"); only `lib/budget-colors.ts`'s name-to-hex mapping used by the UI
changes, not the database.

**Testing**: Vitest (unchanged - no business logic touched), Playwright (existing visual-regression
baselines in `tests/e2e/shell.spec.ts-snapshots/` must be regenerated again for the new palette).

**Target Platform**: Same PWA (phone + desktop browsers)

**Project Type**: Web application (existing Next.js app, no new project)

**Performance Goals**: N/A - pure color-value substitution, no new runtime work

**Constraints**: Must preserve WCAG AA contrast (>=4.5:1) for money-figure text against its
background; must not change the tilted-envelope app icon mark's shape (T125) or any money-handling
logic

**Scale/Scope**: the same file set as the Sage & Honey retheme (`specs/002-sage-honey-retheme/plan.md`):
`app/globals.css`'s `@theme` block, `components/money/styles.ts`, `lib/budget-colors.ts`,
`components/spend/SpendHero.tsx`, `components/shell/{AppShell,FormSheet,Nav,Toast,offline-banner}.tsx`,
`components/cards/{CoverageLegend,StatementRow}.tsx`, `components/more/{history-list,recent-spending}.tsx`,
`components/account/delete-account-sheet.tsx`, `components/shared/combobox.tsx`,
`components/budget/BudgetBoard.tsx`, `components/money/EnvelopesView.tsx`,
`components/spend/rollover-sheet.tsx`, `app/layout.tsx`, `public/manifest.json` - each currently
holds Sage & Honey hex values to be replaced with the new Blush & Lavender hex values
(research.md §1-§2).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Conflict found**: the constitution's "Technology and Constraints" section currently names Sage &
Honey as the owner-approved palette (`specs/002-sage-honey-retheme/`) - locking the app's colors to
that scheme. This feature replaces that scheme, which the constitution's own preamble says overrides
any spec, plan or task unless amended.

**Resolution**: the owner requested this retheme directly and explicitly in this conversation
(reviewing Sage & Honey on staging, finding it too close to the old amber/green scheme, and asking
for the blended Mint & Blush / Lavender Peach replacement, run through the full spec/plan/tasks/
implement flow) - this is the owner approval the Governance section requires for an amendment. As
part of this plan, `.specify/memory/constitution.md`'s Technology line is amended a second time to
name the new Blush & Lavender palette and this feature's spec path, with a version bump and a
second dated amendment-log entry, before implementation proceeds. No other principle (money-as-
integer, ledger-sourced balances, history lock, confirmed moves, allocation order, budget lock, UTC
storage, household isolation, test-first) is touched - this is a visual-only change, same as the
prior retheme.

Gate: PASS, conditional on the constitution amendment landing as part of this feature's first task.

## Project Structure

### Documentation (this feature)

```text
specs/003-blush-lavender-retheme/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md         # Phase 1 output (/speckit-plan command) - not applicable, omitted
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command) - not applicable, omitted
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
.specify/memory/constitution.md   # amended again: name Blush & Lavender, version bump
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

**Structure Decision**: No new files or directories - this feature edits the same files the Sage &
Honey retheme touched, replacing that palette's hex values with the new Blush & Lavender ones, then
regenerates the visual-regression baselines again.

## Complexity Tracking

Not applicable - the one Constitution Check conflict (the Sage-&-Honey-locked palette line) is
resolved above via a second owner-approved amendment, not a justified exception.
