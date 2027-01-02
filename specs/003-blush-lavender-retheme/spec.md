# Feature Specification: Blush & Lavender palette retheme

**Feature Branch**: `003-blush-lavender-retheme`

**Created**: 2027-01-02

**Status**: Draft

**Input**: User description: "The owner looked at the just-shipped Sage & Honey retheme on staging
and found it reads too close to the app's old amber/cream/green scheme - which the design
exploration artifact (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ) itself predicted, since
Sage & Honey was explicitly the 'closest in spirit to Sobie's current amber/green palette, just
softened' direction. The owner instead wants a new palette that blends two of the artifact's other
directions: 'Soft Mint & Blush' (direction 1) and 'Lavender Peach' (direction 2). This replaces the
Sage & Honey palette Sobie is currently running - same scope as that retheme (background/surface/
accent/text, money-in/money-out, the 8 named envelope-section colors, shell chrome, PWA manifest) -
with a new blended palette, while keeping legibility/contrast for peso amounts. The app icon/logo
mark itself (the tilted-envelope shape from T125) stays as-is - only the color palette changes."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A blended, more distinct pastel palette across every screen (Priority: P1)

As the owner who uses Sobie daily to track the household budget, I want the app to use a new
"Blush & Lavender" palette - blending the design exploration's "Soft Mint & Blush" and "Lavender
Peach" directions - instead of the current Sage & Honey palette, so the app reads as a genuinely
different, softer pastel look rather than one that still feels like the old amber/green scheme,
while I can still tell my balances, spending, and envelope categories apart at a glance just as
easily as before.

**Why this priority**: This is the entire scope of the feature - there is only one story.

**Independent Test**: Open each of the app's screens (Budget, Envelopes, Accounts, Cards, More) and
confirm every surface - background, cards, buttons, section colors, positive/negative money
figures - draws from the new Blush & Lavender palette, with no screen left on Sage & Honey's
colors, and that reading a balance or a category still takes the same quick glance it used to.

**Acceptance Scenarios**:

1. **Given** the Budget screen showing a positive leftover amount, **When** the new palette is
   live, **Then** the amount renders in the new palette's money-in color against a background that
   keeps at least the contrast the current scheme had.
2. **Given** the Envelopes screen's list of budget sections/categories, **When** viewed under the
   new palette, **Then** every section draws its color from the new Blush & Lavender section-color
   set, and no two sections next to each other are hard to tell apart.
3. **Given** a negative or over-budget balance anywhere in the app, **When** shown under the new
   palette, **Then** it renders in the new money-out/warning color and stays clearly distinguishable
   from a positive amount.
4. **Given** the app's icon and installed PWA chrome (theme color, background color), **When** the
   new palette is live, **Then** they're updated to stay visually consistent with the in-app
   palette, without altering the tilted-envelope mark's shape.

### Edge Cases

- What happens to the existing Playwright visual-regression baseline screenshots, captured under
  Sage & Honey? They must be deliberately regenerated as part of this change, not left stale or
  silently failing.
- What happens to budget sections' stored color values (e.g. an envelope group or budget section
  currently stores a color by name such as "Green" or "Indigo")? Only the hex value each name
  resolves to changes again; the stored names themselves stay untouched, so no data migration is
  needed.
- Does the tilted-envelope app icon mark (T125) get re-colored? No - its shape and its own amber
  background are out of scope; only the palette used *inside* the app (and the PWA manifest's
  theme/background color) changes.
- The artifact's two source directions don't share one palette by themselves - each has its own
  background/accent/section-color set. Since the owner asked for a *combination*, not a pick
  between them, this feature defines one new blended direction (research.md §1-§2) rather than
  literally alternating between the two directions screen by screen.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST replace its global background, surface/card, primary accent, and
  primary text colors (currently Sage & Honey) with the new Blush & Lavender palette everywhere
  those colors currently appear, across the Budget, Envelopes, Accounts, Cards, and More screens
  and the shared shell chrome (navigation, sheets, toasts).
- **FR-002**: The app MUST replace its positive ("money-in"/leftover) and negative ("money-out"/
  over-budget) indicator colors with the Blush & Lavender equivalents, preserving at least the same
  relative contrast against their backgrounds as the current scheme, and meeting WCAG AA (>=4.5:1)
  against the surfaces they render on (FR-005).
- **FR-003**: The app MUST replace its 8 named envelope/budget-section colors with 8 new Blush &
  Lavender equivalents, keeping the same color *names* used today (Green, Indigo, Rust, Teal, Plum,
  Gold, Forest, Berry) so existing stored data referencing a color by name needs no migration - only
  the hex value each name resolves to changes.
- **FR-004**: The app's PWA manifest theme/background colors MUST be updated to stay visually
  consistent with the new in-app palette. The app icon/favicon files and the tilted-envelope mark's
  shape (T125) MUST NOT change.
- **FR-005**: Money-figure text (balances, amounts) MUST keep WCAG AA-level contrast (at least
  4.5:1) against its background under the new palette.
- **FR-006**: Existing Playwright visual-regression baseline screenshots MUST be regenerated to
  reflect the new palette as part of this change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every screen in the app (Budget, Envelopes, Accounts, Cards, More) visually uses the
  new Blush & Lavender palette, with zero surfaces still on Sage & Honey's colors.
- **SC-002**: A 5-second glance at any screen still lets the owner tell a positive amount from a
  negative one, and one envelope category from another, at least as easily as before the retheme.
- **SC-003**: All automated tests (unit, e2e, visual-regression) pass against the new palette with
  zero regressions outside the deliberate color change itself.
- **SC-004**: The retheme reaches staging in the same work session it's approved in, with no change
  to money math or envelope behavior - a purely visual swap.

## Assumptions

- The design exploration artifact (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ) does not
  itself publish a combined "Mint & Blush + Lavender Peach" direction - it publishes each as its
  own separate, complete direction. The owner's request to combine them is therefore treated as
  authorization to derive one new blended direction from the two directions' published roles and
  swatches (research.md §1-§2), the same way the owner's direct pick of "Sage & Honey" was treated
  as approval for that direction's values verbatim.
- No money-handling or envelope-behavior logic changes as part of this feature - it is a visual/
  theming change layered on top of the existing, unchanged business logic and constitution-
  constrained rules.
- Budget/envelope section color *names* already stored in the database are unchanged; only the hex
  value each name maps to changes, so no data migration is required.
- The change applies uniformly once merged and synced to staging, per this project's existing
  staging-sync workflow.
