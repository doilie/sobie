# Contract: Export HTTP endpoints

**Status**: Phase 1 output. These are the only true HTTP endpoints in v1 (everything else is a Server Action — see `server-actions.md`), because a file download needs a real response, not a server-action return value.

## `GET /api/export`

- **Auth**: requires the caller's session cookie; returns 401 if signed out. Scoped to the caller's household via the same RLS the rest of the app uses — no household ID is accepted as a parameter.
- **Response**: `200`, `Content-Type: text/csv`, `Content-Disposition: attachment; filename="sobie-export-YYYY-MM-DD.csv"`.
- **Body**: one row per ledger transaction (`occurred_at`, `envelope`, `account`, `amount`, `currency`, `description`, `category`), oldest first, plus header row. Row count equals `count(transactions)` for the household (AC-3's acceptance check).
- **Rule IDs**: AC-3.

## `GET /api/cards/:cardId/statements/:cutoffOn/export`

- **Auth**: same as above; 404 if the card doesn't belong to the caller's household (never 403, to avoid confirming a card ID exists in another household).
- **Response**: `200`, `Content-Type: text/csv`, `Content-Disposition: attachment; filename="<card-name>-<cutoffOn>.csv"`.
- **Body**: one row per charge occurrence on that statement (`date`, `description`, `amount`) plus a trailing total row, per spec's "Charges table" export (CC-10).
- **Rule IDs**: CC-10.

## Shared conventions

- Both endpoints build the CSV server-side from the same row-to-CSV formatter (`lib/format.ts`, RFC 4180 quoting) rather than ad hoc string concatenation per route, so quoting/escaping behavior is identical everywhere a CSV is produced.
- Neither endpoint accepts a request body; both are plain `GET`s so they can be triggered by a browser navigation/`<a>` download, matching the prototype's "export" buttons.
