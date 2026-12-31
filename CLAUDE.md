# Sobie

Envelope budgeting PWA (Next.js + TypeScript + Supabase). Built spec-first with GitHub Spec Kit.

## Read first

- `.specify/memory/constitution.md` — rules that override everything else.
- `specs/001-sobie-v1/spec.md` — the approved spec. Cite rule IDs (SP-, EN-, PB-, CC-, AC-) in tests, commits and pull requests.
- `specs/001-sobie-v1/plan.md`, `data-model.md`, `tasks.md` — drafts until the owner approves them.

## Working rules

- Spec Kit flow: `/speckit-plan` → `/speckit-tasks` → `/speckit-implement`. Stop for the owner's approval after plan and after tasks.
- One task per branch and pull request. Write the rule's tests first and see them fail.
- When a phase's last task is merged, offer to update staging. With the owner's go-ahead, run `gh workflow run update-staging.yml --ref main`; it pushes migrations to `sobie-dev`, then merges `main` into `staging`. Never edit a migration once it is merged; add a new one.
- Money is integer minor units; never use floating point for amounts.
- Never commit the owner's spreadsheet or any real financial data. Answer-key fixtures must be anonymised.
- The UI reference is the owner's prototype (Design artifact "Envelope budget app prototype"); ask the owner for screenshots when a screen is unclear.
