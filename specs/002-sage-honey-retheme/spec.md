# Feature Specification: Sage & Honey palette retheme

**Feature Branch**: `002-sage-honey-retheme`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "Retheme the app's visual palette from the current amber/dark/cream/green scheme to 'Sage & Honey' - one of the pastel directions from the Claude Artifact design exploration the owner reviewed (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ), which they've now chosen. This replaces the app's background/surface/accent/text colors, the money-in/money-out colors, and the envelope-section color palette used across Budget, Envelopes, Accounts, Cards and More, while keeping legibility/contrast for peso amounts. The app icon/logo mark itself (the tilted-envelope shape from T125) stays as-is - only the color palette changes, not the mark's shape."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A softer, cohesive palette across every screen (Priority: P1)

As the owner who uses Sobie daily to track the household budget, I want the app to use the "Sage & Honey" pastel palette instead of the current amber/dark/cream/green scheme, so the app feels warmer and more pleasant to look at while I can still tell my balances, spending, and envelope categories apart at a glance just as easily as before.

**Why this priority**: This is the entire scope of the feature - there is only one story.

**Independent Test**: Open each of the app's screens (Budget, Envelopes, Accounts, Cards, More) and confirm every surface - background, cards, buttons, section colors, positive/negative money figures - draws from the new palette, with no screen left on the old colors, and that reading a balance or a category still takes the same quick glance it used to.

**Acceptance Scenarios**:

1. **Given** the Budget screen showing a positive leftover amount, **When** the new palette is live, **Then** the amount renders in the new palette's money-in color against a background that keeps at least the contrast the old scheme had.
2. **Given** the Envelopes screen's list of budget sections/categories, **When** viewed under the new palette, **Then** every section draws its color from the new Sage & Honey section-color set, and no two sections next to each other are hard to tell apart.
3. **Given** a negative or over-budget balance anywhere in the app, **When** shown under the new palette, **Then** it renders in the new money-out/warning color and stays clearly distinguishable from a positive amount.
4. **Given** the app's icon and installed PWA chrome (theme color, background color), **When** the new palette is live, **Then** they're updated to stay visually consistent with the in-app palette, without altering the tilted-envelope mark's shape.

### Edge Cases

- What happens to the existing Playwright visual-regression baseline screenshots, which were captured under the old palette? They must be deliberately regenerated as part of this change, not left stale or silently failing.
- What happens to budget sections' stored color values (e.g. an envelope group or budget section currently stores a color by name such as "Green" or "Indigo")? Only the hex value each name resolves to changes; the stored names themselves are untouched, so no data migration is needed.
- Does the tilted-envelope app icon mark (T125) get re-colored? No - its shape and its own amber background are out of scope for this feature; only the palette used *inside* the app (and the PWA manifest's theme/background color, for chrome consistency) changes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST replace its global background, surface/card, primary accent, and primary text colors with the Sage & Honey palette everywhere those colors currently appear, across the Budget, Envelopes, Accounts, Cards, and More screens and the shared shell chrome (navigation, sheets, toasts).
- **FR-002**: The app MUST replace its positive ("money-in"/leftover) and negative ("money-out"/over-budget) indicator colors with the Sage & Honey equivalents, preserving at least the same relative contrast against their backgrounds as the current scheme.
- **FR-003**: The app MUST replace its 8 named envelope/budget-section colors with 8 new Sage & Honey equivalents, keeping the same color *names* used today so that existing stored data referencing a color by name needs no migration - only the hex value each name resolves to changes.
- **FR-004**: The app's PWA manifest theme/background colors MUST be updated to stay visually consistent with the new in-app palette. The app icon/favicon files and the tilted-envelope mark's shape (T125) MUST NOT change.
- **FR-005**: Money-figure text (balances, amounts) MUST keep WCAG AA-level contrast (at least 4.5:1) against its background under the new palette.
- **FR-006**: Existing Playwright visual-regression baseline screenshots MUST be regenerated to reflect the new palette as part of this change.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every screen in the app (Budget, Envelopes, Accounts, Cards, More) visually uses the new palette, with zero surfaces still on the old amber/dark/cream/green colors.
- **SC-002**: A 5-second glance at any screen still lets the owner tell a positive amount from a negative one, and one envelope category from another, at least as easily as before the retheme.
- **SC-003**: All automated tests (unit, e2e, visual-regression) pass against the new palette with zero regressions outside the deliberate color change itself.
- **SC-004**: The retheme reaches staging in the same work session it's approved in, with no change to money math or envelope behavior - a purely visual swap.

## Assumptions

- The exact Sage & Honey hex values are the ones shown in the "Sage & Honey" direction of the design exploration artifact (https://claude.ai/artifact/8VerkkovqjM1PC3mJ3z6cJ), which the owner has already reviewed and chosen; this spec treats that artifact as the source of truth for the specific colors rather than re-deriving them.
- No money-handling or envelope-behavior logic changes as part of this feature - it is a visual/theming change layered on top of the existing, unchanged business logic and constitution-constrained rules.
- Budget/envelope section color *names* already stored in the database are unchanged; only the hex value each name maps to changes, so no data migration is required.
- The change applies uniformly once merged and synced to staging, per this project's existing staging-sync workflow.
