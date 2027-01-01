# Quickstart: validating the Sage & Honey retheme

## Prerequisites

- Local Supabase running (`npx supabase start`), local dev server running (`npx next dev`)
- No new seed data needed - this is a pure visual change, any existing household works

## Visual check

1. Sign in and open each screen: Budget, Envelopes, Accounts, Cards, More.
2. Confirm every background, card, button and label uses the new Sage & Honey colors
   (research.md §1) - no screen still shows the old amber `#F2B544`/cream `#FFF8EC`/dark `#1B1B1F`.
3. Confirm every budget section/envelope group's color chip matches its new hex (research.md §2)
   while still showing the same name it always did (e.g. "Green" still labels the section that
   used to be `#3F8D5B` and now is `#B9CBA0`).
4. Confirm a positive balance (e.g. Budget screen's Leftover, a Future Spendable envelope's
   balance) renders in the new money-in green, and a negative/over-budget balance (e.g. an
   overspent envelope, a CC-5 shortfall warning) renders in the new money-out color.
5. Confirm the PWA manifest's theme/background color (`public/manifest.json`) and the app's
   `<meta name="theme-color">` (`app/layout.tsx`) match the new background/accent - check via
   the browser's PWA install prompt or dev tools' Application/Manifest panel.

## Automated checks

```bash
npx tsc --noEmit
npx eslint .
npx prettier --check .
npx vitest run                      # unchanged - no business logic touched
npx playwright test --update-snapshots tests/e2e/shell.spec.ts   # regenerate visual baselines
npx playwright test                 # full suite, now including the regenerated baselines
```

## Expected outcome

Every automated check passes, the regenerated `shell.spec.ts` snapshots show the new palette, and
a manual walk through all five screens (step above) shows no leftover old-palette surface anywhere.
