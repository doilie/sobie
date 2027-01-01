# Research: Sage & Honey palette retheme

## 1. Exact palette values

**Decision**: use the "Sage & Honey" direction exactly as published in the design exploration
artifact (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ, direction 4):

| Role | Old | New |
|---|---|---|
| Background | `#FFF8EC` (cream) | `#FAF8F2` |
| Surface (cards) | `#FFFFFF` | `#FFFFFF` (unchanged) |
| Card border | `#ECE7DC` | `#ECE7DC` (unchanged) |
| Primary text | `#1B1B1F` / `#16211D` | `#3A3630` |
| Muted/label text | `#5B6661` | `#8A8F8B` |
| Accent / primary button bg | `#F2B544` (gold) | `#F0C37E` (honey) |
| Primary button text | `#1B1B1F` | `#4A3413` |
| Input/neutral border | `#DAD6CB` | `#E4DFD3` |
| Money in / positive | `#1D9E75` | `#4F8F52` |
| Money out / negative / danger | `#A3301F` (and `#9B2C14` strong) | `#C15B43` |
| Warning background / ink | `#FBEBC4` / `#7A5410` | kept as-is (not part of the five core
  Sage & Honey swatches; see Assumptions) |

**Rationale**: the artifact's own accessibility note for this direction says it's "the easiest
retrofit - contrast ratios stay close to the current app's since accents are mid-tone rather than
very light; text/money colors barely need to change from what Sobie already uses" - confirmed by
eyeballing the new pairs: `#3A3630` on `#FAF8F2`/`#FFFFFF` and `#4F8F52`/`#C15B43` on white all
sit comfortably past 4.5:1 (FR-005), same as the current `#1B1B1F`/`#1D9E75`/`#A3301F` pairs did.

**Alternatives considered**: the other four directions (Soft Mint & Blush, Lavender Peach, Sky &
Coral, Lilac Bloom) from the same artifact - not chosen, since the owner picked Sage & Honey
directly.

## 2. Section/category colors

**Decision**: map the 8 existing named section colors to the artifact's 8 Sage & Honey section
swatches by closest analog, keeping every name unchanged (`lib/budget-colors.ts`'s `SECTION_COLORS`
array and the `budget_sections.color`/`envelope_groups` check constraints are untouched - FR-003):

| Name | Old hex (`--color-cat-*` / `COLOR_SWATCH`) | New hex |
|---|---|---|
| Green | `#135E4B` / `#3F8D5B` | `#B9CBA0` (Sage) |
| Indigo | `#3E3C9B` / `#5B5FC7` | `#A3AEDD` (Indigo) |
| Rust | `#B3472B` / `#B5543A` | `#E3A6A6` (Rose) |
| Teal | `#0E5F75` / `#2E8B8B` | `#8FC3BE` (Teal) |
| Plum | `#6E2F72` / `#8A4F8E` | `#B79BC4` (Plum) |
| Gold | `#8A6412` / `#C79B2E` | `#F0C37E` (Honey) |
| Forest | `#2F7D5B` / `#355E3B` | `#7FA583` (Forest) |
| Berry | `#8E3A6B` / `#9B2C5C` | `#CE8AA6` (Berry) |

**Rationale**: this codebase already keeps two parallel copies of these 8 colors - `app/globals.css`'s
`--color-cat-*` tokens (dark, used nowhere via `className`) and `components/budget/BudgetBoard.tsx`'s
`COLOR_SWATCH` map (a lighter/brighter variant, actually rendered as the small section dots). Both
get the new hex per name above; `COLOR_SWATCH`'s values are the ones a user actually sees today.

**Alternatives considered**: re-deriving 8 new colors from scratch instead of reusing the artifact's
own section swatches - rejected, since the artifact was already reviewed and approved by the owner
and its 8 colors were themselves designed to read well together in this exact app.

## 3. Constitution amendment

**Decision**: amend `.specify/memory/constitution.md`'s "Technology and Constraints" line from
*"Tailwind theme copied from the prototype (cream background, gold actions, Fredoka for numbers
and headings, Inter for text)"* to drop the specific cream/gold color call-out, keeping the
typography half unchanged, with a version bump (1.0.0 → 1.1.0, a backward-compatible clarification
rather than a principle removal) and a dated amendment note.

**Rationale**: the constitution's own preamble says it overrides any spec, plan or task; its
Governance section requires owner approval, a decision-log note, and a version bump for any
amendment. The owner requested this retheme directly in conversation, which is that approval.

**Alternatives considered**: leaving the constitution text as-is and treating the retheme as a
one-off exception - rejected, since the text is a flat factual claim ("cream background, gold
actions") that would become wrong the moment this feature ships, not a principle to work around.

## 4. Visual-regression baselines

**Decision**: regenerate `tests/e2e/shell.spec.ts-snapshots/*.png` (`npx playwright test
tests/e2e/shell.spec.ts --update-snapshots`) as the last implementation step, after every color
change lands - not before.

**Rationale**: these are the only snapshot-based tests in the suite; they exist specifically to
catch unintended visual drift, so they *should* fail until the retheme is complete and then get
regenerated deliberately, matching FR-006.

**Alternatives considered**: deleting and not regenerating the snapshots - rejected, since that
would remove the regression protection the constitution's own testing conventions rely on for the
next visual change.
