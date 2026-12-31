// RFC 4180 CSV quoting, shared by every export route (contracts/export-api.md) so escaping is
// identical everywhere a CSV is produced, rather than ad hoc string concatenation per route.

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function csvRow(fields: (string | number)[]): string {
  return fields.map((f) => csvField(String(f))).join(",");
}

export function csvDocument(rows: (string | number)[][]): string {
  return rows.map(csvRow).join("\r\n") + "\r\n";
}
