"use client";

import { useMemo, useState } from "react";
import { cardStyle, inputStyle } from "@/components/money/styles";

export type HistoryEntry = {
  id: string;
  dateLabel: string;
  primary: string;
  secondary: string;
  amountFormatted: string;
  negative: boolean;
  searchText: string;
};

// "Search history" (spec.md's More screen) - filters client-side since a single household's
// transaction history is small enough that a server round trip per keystroke buys nothing.
export function HistoryList({ entries }: { entries: HistoryEntry[] }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.searchText.includes(q));
  }, [entries, search]);

  const days: { dateLabel: string; entries: HistoryEntry[] }[] = [];
  for (const entry of filtered) {
    let day = days.find((d) => d.dateLabel === entry.dateLabel);
    if (!day) {
      day = { dateLabel: entry.dateLabel, entries: [] };
      days.push(day);
    }
    day.entries.push(entry);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search history"
        aria-label="Search history"
        style={inputStyle}
      />
      {days.length === 0 ? (
        <p style={{ margin: 0, color: "#5B6661" }}>No matching transactions.</p>
      ) : (
        days.map((day) => (
          <div
            key={day.dateLabel}
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <span
              style={{ fontSize: "12px", fontWeight: 700, color: "#5B6661" }}
            >
              {day.dateLabel}
            </span>
            <div style={{ ...cardStyle, padding: "0 16px" }}>
              {day.entries.map((entry, index) => (
                <div
                  key={entry.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "12px 0",
                    borderTop: index > 0 ? "1px solid #ECE7DC" : undefined,
                  }}
                >
                  <span
                    style={{
                      minWidth: 0,
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                    }}
                  >
                    <span style={{ overflowWrap: "anywhere" }}>
                      {entry.primary}
                    </span>
                    <span style={{ fontSize: "12px", color: "#5B6661" }}>
                      {entry.secondary}
                    </span>
                  </span>
                  <span
                    style={{
                      fontWeight: 700,
                      whiteSpace: "nowrap",
                      color: entry.negative ? "#16211D" : "#166A52",
                    }}
                  >
                    {entry.amountFormatted}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
