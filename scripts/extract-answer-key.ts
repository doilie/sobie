// Owner-run tool (T035). Reads the owner's real accounts-v2-2026.xlsx locally and writes an
// anonymised fixture to tests/answer-key/2026-09.json. The spreadsheet itself never enters the
// repo (constitution: "the owner's spreadsheet and any real financial data never enter the
// repository"). Usage:
//
//   node scripts/extract-answer-key.ts <path-to-accounts-v2-2026.xlsx> [--month=9] [--year=2026] [--out=tests/answer-key/2026-09.json]
//
// What this does and doesn't anonymise, per the owner's decisions:
// - Descriptions are replaced entirely with a sequential placeholder ("Transaction N") -
//   free-text descriptions can contain payee names, so they never survive into the fixture.
// - Account, group (sheet name) and envelope (Type column) labels are kept as-is - they're
//   structural, not personally identifying.
// - Amounts are NOT kept as-is: the real spreadsheet is real financial data, so every amount is
//   rescaled and jittered with Math.random() (not a fixed/seeded value - the scale factors are
//   never recorded anywhere, so the real figures can't be recovered from the committed fixture
//   plus this script's source). Expected balances are then computed from the ALTERED amounts,
//   not the spreadsheet's own totals - the replay test (T036) checks the engine's math against
//   this fixture, not against real money.
import * as path from "node:path";
import * as fs from "node:fs";
import XLSX from "xlsx";

type LedgerRow = {
  group: string;
  envelope: string;
  account: string;
  date: Date;
  amountMinor: number;
};

// Sheets that are formula-driven roll-ups, not raw ledger rows - never read as transactions.
const SUMMARY_SHEET_PATTERNS = [/summary/i, /^monthly spendable$/i];

// "Date | Description | Type | Account | Amount", starting row 4 (per the okane skill's
// documented ledger sheet format) - row index 3 once header rows 1-3 are skipped.
const LEDGER_HEADER_ROW_COUNT = 3;

function parseArgs(argv: string[]) {
  const [inputPath, ...rest] = argv;
  if (!inputPath) {
    throw new Error(
      "Usage: node scripts/extract-answer-key.ts <path-to-accounts-v2-2026.xlsx> [--month=9] [--year=2026] [--out=tests/answer-key/2026-09.json]",
    );
  }
  let month = 9;
  let year = 2026;
  let out = "tests/answer-key/2026-09.json";
  for (const arg of rest) {
    const [flag, value] = arg.split("=");
    if (flag === "--month") month = Number(value);
    else if (flag === "--year") year = Number(value);
    else if (flag === "--out") out = value;
  }
  return { inputPath, month, year, out };
}

function isLedgerSheet(name: string): boolean {
  return !SUMMARY_SHEET_PATTERNS.some((pattern) => pattern.test(name));
}

function toAmountMinor(value: unknown): number | null {
  if (typeof value !== "number" || Number.isNaN(value)) return null;
  return Math.round(value * 100);
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  return null;
}

function readLedgerRows(workbook: XLSX.WorkBook): LedgerRow[] {
  const rows: LedgerRow[] = [];
  for (const sheetName of workbook.SheetNames) {
    if (!isLedgerSheet(sheetName)) continue;
    const sheet = workbook.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      header: ["date", "description", "type", "account", "amount"],
      range: LEDGER_HEADER_ROW_COUNT,
    });
    for (const r of raw) {
      const date = toDate(r.date);
      const amountMinor = toAmountMinor(r.amount);
      const account = typeof r.account === "string" ? r.account.trim() : "";
      const envelope = typeof r.type === "string" ? r.type.trim() : "";
      if (!date || amountMinor === null || !account || !envelope) continue;
      rows.push({ group: sheetName, envelope, account, date, amountMinor });
    }
  }
  return rows;
}

function endOfMonth(year: number, month: number): Date {
  return new Date(year, month, 0, 23, 59, 59, 999);
}

// Random, unseeded, and never recorded - this is what makes the alteration one-way. Anyone with
// both this script's source and the committed fixture still cannot recover the real amounts.
function alterAmountMinor(amountMinor: number): number {
  if (amountMinor === 0) return 0;
  const sign = Math.sign(amountMinor);
  const magnitude = Math.abs(amountMinor);
  const scale = 0.5 + Math.random(); // 0.5x - 1.5x
  const jitter = Math.floor(Math.random() * 500); // up to +4.99 in jitter noise
  return sign * (Math.round(magnitude * scale) + jitter);
}

function main() {
  const { inputPath, month, year, out } = parseArgs(process.argv.slice(2));
  const workbook = XLSX.readFile(inputPath, { cellDates: true });
  const cutoff = endOfMonth(year, month);

  const rows = readLedgerRows(workbook).filter((r) => r.date <= cutoff);
  if (rows.length === 0) {
    throw new Error(
      `No ledger rows found on or before ${cutoff.toISOString().slice(0, 10)}. Check --month/--year or the sheet layout.`,
    );
  }

  const accounts = new Set<string>();
  const envelopes = new Map<string, { group: string; envelope: string }>();
  const expectedAccountBalances: Record<string, number> = {};
  const expectedEnvelopeBalances: Record<string, number> = {};
  const transactions: Array<{
    account: string;
    group: string;
    envelope: string;
    date: string;
    amountMinor: number;
    description: string;
  }> = [];

  rows.forEach((row, i) => {
    const altered = alterAmountMinor(row.amountMinor);
    const envelopeKey = `${row.group}::${row.envelope}`;

    accounts.add(row.account);
    envelopes.set(envelopeKey, { group: row.group, envelope: row.envelope });
    expectedAccountBalances[row.account] =
      (expectedAccountBalances[row.account] ?? 0) + altered;
    expectedEnvelopeBalances[envelopeKey] =
      (expectedEnvelopeBalances[envelopeKey] ?? 0) + altered;

    transactions.push({
      account: row.account,
      group: row.group,
      envelope: row.envelope,
      date: row.date.toISOString().slice(0, 10),
      amountMinor: altered,
      description: `Transaction ${i + 1}`,
    });
  });

  const fixture = {
    month: `${year}-${String(month).padStart(2, "0")}`,
    accounts: [...accounts].sort(),
    envelopes: [...envelopes.values()].sort((a, b) =>
      `${a.group}::${a.envelope}`.localeCompare(`${b.group}::${b.envelope}`),
    ),
    transactions,
    expectedAccountBalances,
    expectedEnvelopeBalances,
  };

  const outPath = path.resolve(out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(fixture, null, 2) + "\n");

  console.log(`Wrote ${outPath}`);
  console.log(
    `${transactions.length} transactions, ${accounts.size} accounts, ${envelopes.size} envelopes.`,
  );
  console.log(
    'Review the file before committing: every description should read "Transaction N", and amounts should look nothing like the real spreadsheet.',
  );
}

main();
