# Tasks: Blush & Lavender palette retheme

**Input**: [spec.md](./spec.md), [plan.md](./plan.md), [research.md](./research.md), [quickstart.md](./quickstart.md)

**Tests**: no new automated tests are added (pure visual change, no new logic to unit-test); the
existing Playwright visual-regression baselines are regenerated as the final task.

**Organization**: single user story (US1 - the whole feature is one visual change), so tasks are
grouped by the area of the codebase they touch rather than by separate stories.

## Phase 1: Setup

- [X] T001 Amend `.specify/memory/constitution.md`'s "Technology and Constraints" line a second
  time to name the new Blush & Lavender palette and this feature's spec path in place of Sage &
  Honey's, bump the version (1.1.0 → 1.2.0) and add a second dated amendment note - the owner's
  approval for this is the request that started this feature (research.md §3).

## Phase 2: Blush & Lavender colors (US1)

- [X] T001a Verify, before any money-in/money-out hex lands anywhere, that the colors actually
  meet FR-005's WCAG AA floor (>=4.5:1 against white) via the relative-luminance formula
  (`L = 0.2126R+0.7152G+0.0722B` in linearized sRGB, contrast `(L1+0.05)/(L2+0.05)`) - not just
  eyeballed, since a flat per-channel average of the two source directions' money-in/money-out
  swatches (`#57A782`/`#DD847B`) computed to only ~2.9:1/~4.4:1, short of the floor. Darkened
  along the same blended hue to `#357A5F`/`#B5503F` (>=5:1 each) before T002 used them - see
  research.md §1's note for the full computation.
- [X] T002 [P] [US1] Update `app/globals.css`'s `@theme` token block to the new hex values
  (research.md §1/§2): `--color-cream`, `--color-cream-border`, `--color-ink`,
  `--color-ink-strong`, `--color-ink-muted`, `--color-border`, `--color-border-soft`,
  `--color-gold`/`--color-gold-ink`, `--color-green`/`--color-green-light`/`--color-green-bright`,
  `--color-danger`/`--color-danger-strong`, and all 8 `--color-cat-*` tokens.
- [X] T003 [P] [US1] Update `components/money/styles.ts`'s `cardStyle`, `inputStyle`,
  `labelStyle`, `primaryButtonStyle`, and `secondaryButtonStyle` hex values to match research.md §1.
- [X] T004 [P] [US1] Update `lib/budget-colors.ts` and `components/budget/BudgetBoard.tsx`'s
  `COLOR_SWATCH` map to the 8 new section-color hex values (research.md §2), keeping every
  existing color *name* unchanged.
- [X] T005 [P] [US1] Update `components/spend/SpendHero.tsx`'s mascot colors to the new
  background/accent pair, without changing the mascot's shape or expressions.
- [X] T006 [P] [US1] Update shell chrome colors in `components/shell/AppShell.tsx`,
  `components/shell/FormSheet.tsx`, `components/shell/Nav.tsx`, `components/shell/Toast.tsx`,
  and `components/shell/offline-banner.tsx` to research.md §1's new values.
- [X] T007 [P] [US1] Update the remaining screens' inline colors to research.md §1's new
  money-in/money-out/text/border values: `components/cards/CoverageLegend.tsx`,
  `components/cards/StatementRow.tsx`, `components/more/history-list.tsx`,
  `components/more/recent-spending.tsx`, `components/account/delete-account-sheet.tsx`,
  `components/shared/combobox.tsx`, `components/money/EnvelopesView.tsx`, and
  `components/spend/rollover-sheet.tsx`.
- [X] T008 [US1] Update `app/layout.tsx`'s metadata theme color and `public/manifest.json`'s
  `theme_color`/`background_color` to the new background/accent (research.md §1).

## Phase 3: Polish

- [X] T009 Regenerate `tests/e2e/shell.spec.ts-snapshots/*.png` (Docker-based Linux Playwright
  technique, quickstart.md) and run quickstart.md's full validation (automated checks + the
  five-screen manual walk-through) to confirm no surface was missed.

## Dependencies & Execution Order

- T001 (constitution amendment) blocks every other task - the Constitution Check gate in plan.md
  is conditional on it landing first.
- T002-T008 touch disjoint files and can proceed in any order or in parallel once T001 lands.
- T009 depends on T002-T008 all being complete (it's the final regression check and baseline
  regen, not useful to run mid-way).

## Implementation Strategy

This is small enough to implement and ship as a single increment rather than splitting into an
MVP-then-iterate sequence: T001 first, then T002-T008 (in any order), then T009 last.
