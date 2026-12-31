import { describe, expect, it } from "vitest";
import { csvDocument, csvRow } from "@/lib/format";

describe("csvRow", () => {
  it("joins fields with commas", () => {
    expect(csvRow(["2026-12-05", "Groceries", 12.5])).toBe(
      "2026-12-05,Groceries,12.5",
    );
  });

  it("quotes a field containing a comma", () => {
    expect(csvRow(["Coffee, large"])).toBe('"Coffee, large"');
  });

  it("quotes a field containing a quote, doubling it", () => {
    expect(csvRow(['Bob\'s "big" sale'])).toBe('"Bob\'s ""big"" sale"');
  });

  it("quotes a field containing a newline", () => {
    expect(csvRow(["line one\nline two"])).toBe('"line one\nline two"');
  });

  it("leaves a plain field unquoted", () => {
    expect(csvRow(["plain"])).toBe("plain");
  });
});

describe("csvDocument", () => {
  it("joins rows with CRLF and ends with a trailing CRLF", () => {
    expect(
      csvDocument([
        ["a", "b"],
        ["c", "d"],
      ]),
    ).toBe("a,b\r\nc,d\r\n");
  });
});
