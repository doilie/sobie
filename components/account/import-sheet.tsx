"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import {
  cardStyle,
  labelStyle,
  primaryButtonStyle,
} from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { requestImport, type RequestImportInput } from "@/lib/actions/account";

type ParsedRow = RequestImportInput["rows"][number];

// Same ledger sheet layout as scripts/extract-answer-key.ts documents (the okane skill's
// format): "Date | Description | Type | Account | Amount", starting row 4. Parsed here instead
// of shared with that script because it reads from the filesystem server-side - this runs
// entirely in the browser (plan.md's decision), so the uploaded file never reaches the server
// until after the owner reviews the row count and confirms.
const SUMMARY_SHEET_PATTERNS = [/summary/i, /^monthly spendable$/i];
const LEDGER_HEADER_ROW_COUNT = 3;

// xlsx's cellDates builds each date cell as a local-midnight Date, so reading it back through
// getFullYear/getMonth/getDate recovers the calendar date it represents. toISOString() instead
// converts to UTC first, which silently shifts the date back a day in any positive UTC-offset
// time zone (such as the household's own Asia/Manila) - a real-money correctness bug for an
// import, not just a display quirk.
function toDateOnly(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function parseWorkbook(file: File): Promise<ParsedRow[]> {
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });

  const rows: ParsedRow[] = [];
  for (const sheetName of workbook.SheetNames) {
    if (SUMMARY_SHEET_PATTERNS.some((p) => p.test(sheetName))) continue;
    const sheet = workbook.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      header: ["date", "description", "type", "account", "amount"],
      range: LEDGER_HEADER_ROW_COUNT,
    });
    for (const r of raw) {
      const date = r.date instanceof Date ? r.date : null;
      const amount = typeof r.amount === "number" ? r.amount : null;
      const account = typeof r.account === "string" ? r.account.trim() : "";
      const envelope = typeof r.type === "string" ? r.type.trim() : "";
      const description =
        typeof r.description === "string" ? r.description.trim() : "";
      if (!date || amount === null || !account || !envelope) continue;
      rows.push({
        group: sheetName,
        envelope,
        account,
        occurredAt: toDateOnly(date),
        amountMinor: Math.round(amount * 100),
        description: description || "Imported transaction",
      });
    }
  }
  return rows;
}

function ImportFields({
  rowCount,
  onFile,
}: {
  rowCount: number | null;
  onFile: (file: File) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Spreadsheet file
        <input
          type="file"
          accept=".xlsx"
          aria-label="Spreadsheet file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
          }}
        />
      </label>
      {rowCount !== null && (
        <div style={{ ...cardStyle, padding: "12px 14px", fontSize: "14px" }}>
          {rowCount > 0
            ? `${rowCount} row${rowCount === 1 ? "" : "s"} ready to import.`
            : "No importable rows found in that file."}
        </div>
      )}
    </div>
  );
}

export function ImportSheet() {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const rowsRef = useRef<ParsedRow[]>([]);

  function openForm(error?: string, rowCount: number | null = null) {
    openSheet({
      title: "Import from spreadsheet",
      error,
      saveLabel: rowsRef.current.length
        ? `Import ${rowsRef.current.length} rows`
        : "Import",
      onSave: () => void handleImport(),
      children: (
        <ImportFields
          rowCount={rowCount}
          onFile={(file) => void handleFile(file)}
        />
      ),
    });
  }

  async function handleFile(file: File) {
    try {
      const rows = await parseWorkbook(file);
      rowsRef.current = rows;
      openForm(undefined, rows.length);
    } catch {
      rowsRef.current = [];
      openForm("Couldn't read that file. Make sure it's a .xlsx spreadsheet.");
    }
  }

  async function handleImport() {
    if (rowsRef.current.length === 0) {
      openForm("Choose a spreadsheet first.", 0);
      return;
    }
    const result = await requestImport({ rows: rowsRef.current });
    if (!result.ok) {
      openForm(result.reason, rowsRef.current.length);
      return;
    }
    closeSheet();
    rowsRef.current = [];
    router.refresh();
    const skippedNote = result.skipped.length
      ? ` Set these up first and re-import to add them: ${result.skipped.join(", ")}.`
      : "";
    showToast(`Imported ${result.importedCount} rows.${skippedNote}`);
  }

  return (
    <button
      type="button"
      onClick={() => {
        rowsRef.current = [];
        openForm();
      }}
      style={{ ...primaryButtonStyle, width: "100%" }}
    >
      Import from spreadsheet
    </button>
  );
}
