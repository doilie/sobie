# Quickstart: validating the Blush & Lavender retheme

## Prerequisites

- Local Supabase running (`npx supabase start`), local dev server running (`npx next dev`)
- No new seed data needed - this is a pure visual change, any existing household works

## Visual check

1. Sign in and open each screen: Budget, Envelopes, Accounts, Cards, More.
2. Confirm every background, card, button and label uses the new Blush & Lavender colors
   (research.md §1) - no screen still shows Sage & Honey's sage `#B9CBA0`/honey `#F0C37E`/cream
   `#FAF8F2`.
3. Confirm every budget section/envelope group's color chip matches its new hex (research.md §2)
   while still showing the same name it always did (e.g. "Green" still labels the section that was
   Sage & Honey's `#B9CBA0` and is now `#A8DAC8`).
4. Confirm a positive balance (e.g. Budget screen's Leftover, a Future Spendable envelope's
   balance) renders in the new money-in green (`#357A5F`), and a negative/over-budget balance
   (e.g. an overspent envelope, a CC-5 shortfall warning) renders in the new money-out color
   (`#B5503F`).
5. Confirm the PWA manifest's theme/background color (`public/manifest.json`) and the app's
   `<meta name="theme-color">` (`app/layout.tsx`) match the new background/accent - check via the
   browser's PWA install prompt or dev tools' Application/Manifest panel.

## Automated checks

```bash
npx tsc --noEmit
npx eslint .
npx prettier --check .
npx vitest run                      # unchanged - no business logic touched
npx playwright test --update-snapshots tests/e2e/shell.spec.ts   # regenerate visual baselines
npx playwright test                 # full suite, now including the regenerated baselines
```

If the Playwright `--update-snapshots` CLI path reports "passed" but the committed `-linux.png`
files' mtimes/contents don't actually change (seen once already, in the Sage & Honey cycle), fall
back to the Docker-based Linux snapshot technique: run a Linux `mcr.microsoft.com/playwright`
container with `.next`/`node_modules` shadowed by anonymous volumes (so Next.js's dev lock and
native bindings aren't inherited from the Windows bind mount), `npm ci` inside it, then drive
`chromium.launch()` + manual `page.screenshot()` directly for each of the 6 scenario/viewport
combinations instead of the `playwright test` CLI runner.

## Expected outcome

Every automated check passes, the regenerated `shell.spec.ts` snapshots show the new Blush &
Lavender palette, and a manual walk through all five screens (step above) shows no leftover
Sage & Honey surface anywhere.
