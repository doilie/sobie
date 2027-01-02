# Research: Blush & Lavender palette retheme

## 1. Exact palette values

**Decision**: derive one new "Blush & Lavender" direction by blending the design exploration
artifact's (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ) direction 1 ("Soft Mint & Blush")
and direction 2 ("Lavender Peach") role-by-role - re-fetched and re-verified against the live
artifact, not assumed from memory:

| Role | Soft Mint & Blush (dir. 1) | Lavender Peach (dir. 2) | Blended "Blush & Lavender" |
|---|---|---|---|
| Background | `#FBF7F3` | `#F9F6FC` | `#FAF7F8` |
| Surface (cards) | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` (unchanged) |
| Card border | `#ECE7DC` | `#ECE7DC` | `#ECE7DC` (unchanged) |
| Primary text | `#3A3A3C` | `#3D3748` | `#3C3942` |
| Muted/label text | `#8A8F8B` (artifact base gray, both directions) | same | `#8A8F8B` (unchanged) |
| Accent / primary button bg | `#F7B8C4` (blush) | `#C9AEDE` (lavender) | `#E0B3D1` |
| Primary button text (accent-ink) | `#3A3A3C` | `#3D3748` | `#4A2F42` (deepened accent hue, same role as Sage & Honey's `#4A3413` gold-ink) |
| Input/neutral border | n/a (artifact doesn't separate this from card border) | n/a | `#E8E1E3` |
| Money in / positive | `#4FAE8B` | `#5E9F78` | `#357A5F` (darkened from the `#57A782` flat blend - see note) |
| Money out / negative / danger | `#E08A8A` | `#D97E6C` | `#B5503F` (darkened from the `#DD847B` flat blend - see note) |
| Warning background / ink | n/a | n/a | kept as-is `#FBEBC4` / `#7A5410` (not part of either source direction's swatches, same as the Sage & Honey precedent) |

**Rationale**: a flat per-channel average of the two directions' money-in/money-out swatches
(`#57A782` green, `#DD847B` red) computes to roughly 2.9:1 and 4.4:1 against white using the WCAG
relative-luminance formula - short of FR-005's 4.5:1 floor, unlike the Sage & Honey precedent whose
source swatches happened to already be mid-tone enough. Darkening both along the same hue (to
`#357A5F` and `#B5503F`) while keeping the blended hue character brings both to >=5:1 against white,
verified by the same formula (`L = 0.2126R+0.7152G+0.0722B` in linearized sRGB, contrast
`(L1+0.05)/(L2+0.05)`). The background/text/accent blends don't need this treatment: a dark
near-black text (`#3C3942`) on a near-white background (`#FAF7F8`) clears 4.5:1 by a wide margin
regardless of the exact blend, and the accent-ink/accent pairing (`#4A2F42` on `#E0B3D1`) computes
to ~6.2:1.

**Alternatives considered**:
- *Picking one direction outright instead of blending* - rejected, the owner explicitly asked for a
  combination of both, not a pick between them (same ask this spec's Edge Cases section addresses).
- *A literal 50/50 RGB average for every role, including money-in/out* - rejected once contrast
  math showed it fails FR-005; darkening along the same hue preserves the "blend of both
  directions" character while actually meeting the accessibility bar the precedent only eyeballed.
- The other three directions (Sky & Coral, Sage & Honey - currently live, Lilac Bloom) - not
  chosen, since the owner asked specifically for Mint & Blush combined with Lavender Peach.

## 2. Section/category colors

**Decision**: map the 8 existing named section colors (unchanged names, same as every prior
retheme - FR-003) to a blend of each direction's closest-analog section swatch:

| Name | Soft Mint & Blush analog | Lavender Peach analog | Blended new hex |
|---|---|---|---|
| Green | Mint `#A8DDCE` | Mint `#A8D8C2` | `#A8DAC8` |
| Indigo | Lilac `#C9B8E8` | Lavender `#C9AEDE` | `#C9B3E3` |
| Rust | Coral `#F4A8A0` | Peach `#F6C6A0` | `#F5B7A0` |
| Teal | Sky `#A9D4E8` | Sky `#A7C7E8` | `#A8CDE8` |
| Plum | Berry-pink `#E3A0C4` | Plum `#B79CC9` | `#CD9EC6` |
| Gold | Butter `#F5DFA0` | Gold `#EAD18B` | `#F0D895` |
| Forest | Sage `#B7CBA0` | Mint `#A8D8C2` | `#AFD1B1` |
| Berry | Berry-pink `#E3A0C4` | Berry `#D694AE` | `#DC9AB9` |

**Rationale**: every one of these stays a light, mid-saturation pastel swatch (never used as text,
only as a small section dot/chip - same as every prior palette, and explicitly called out in the
artifact's own accessibility notes for both source directions: section-color dots never have to
carry contrast on their own, only the money-in/out figures and body text do). Blending per-name
analogs keeps both source directions visibly present in the result, rather than the result reading
as one direction with the other only in the money/accent roles.

**Alternatives considered**: re-deriving 8 new colors from scratch instead of blending the two
directions' own section swatches - rejected, for the same reason as the Sage & Honey precedent:
both source directions were already reviewed by the owner and designed to read well together, so
blending them preserves that groundwork instead of discarding it.

## 3. Constitution amendment

**Decision**: amend `.specify/memory/constitution.md`'s "Technology and Constraints" line again,
from *"...color palette as currently approved by the owner (Sage & Honey as of 2027-01-01 - see
`specs/002-sage-honey-retheme/`)"* to name the new Blush & Lavender palette and this feature's spec
path and date, with a version bump (1.1.0 -> 1.2.0, a backward-compatible clarification like the
prior amendment) and a second dated amendment-log entry.

**Rationale**: the constitution's own preamble says it overrides any spec, plan or task; its
Governance section requires owner approval, a decision-log note, and a version bump for any
amendment - identical requirement to the Sage & Honey amendment, now applied a second time. The
owner requested this retheme directly in conversation (reacting to Sage & Honey on staging and
asking for this specific blended replacement), which is that approval.

**Alternatives considered**: leaving the Sage & Honey amendment-log entry as the only one and just
editing the Technology line in place without a new log entry - rejected, since the Governance
section requires a decision-log note for *every* amendment, not just the first, and erasing the
historical record of the Sage & Honey decision would make the amendment log misleading about when
each palette was actually approved.

## 4. Visual-regression baselines

**Decision**: regenerate `tests/e2e/shell.spec.ts-snapshots/*.png` as the last implementation step,
using the Docker-based Linux Playwright technique (quickstart.md), not the bare
`npx playwright test --update-snapshots` CLI path, which in the Sage & Honey cycle silently left
the committed `-linux.png` files untouched despite reporting "passed" (root cause not fully
isolated - suspected stray host-side dev-server/networking interference - but reliably avoided by
driving `chromium.launch()` + manual `page.screenshot()` directly instead of the CLI runner).

**Rationale**: these are the only snapshot-based tests in the suite; they exist specifically to
catch unintended visual drift, so they *should* fail until the retheme is complete and then get
regenerated deliberately, matching FR-006. The Sage & Honey cycle already demonstrated the bare CLI
update path is not reliable on this Windows host for this suite.

**Alternatives considered**: trusting `--update-snapshots` alone again - rejected, already proven
unreliable; deleting and not regenerating the snapshots - rejected, since that would remove the
regression protection the constitution's own testing conventions rely on for the next visual
change.
