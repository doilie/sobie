import Link from "next/link";
import { cardStyle } from "@/components/money/styles";

export type RecentSpendingEntry = {
  id: string;
  label: string;
  amountFormatted: string;
  negative: boolean;
};

export type RecentSpendingDay = {
  dateLabel: string;
  entries: RecentSpendingEntry[];
};

export function RecentSpending({ days }: { days: RecentSpendingDay[] }) {
  return (
    <div
      style={{
        ...cardStyle,
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700 }}>
          Recent spending
        </h2>
        <Link
          href="/more/history"
          style={{ fontSize: "13px", fontWeight: 700, color: "#123D33" }}
        >
          See all
        </Link>
      </div>
      {days.length === 0 ? (
        <p style={{ margin: 0, color: "#5B6661" }}>No spending yet.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {days.map((day) => (
            <div
              key={day.dateLabel}
              style={{ display: "flex", flexDirection: "column", gap: "6px" }}
            >
              <span
                style={{ fontSize: "12px", fontWeight: 700, color: "#5B6661" }}
              >
                {day.dateLabel}
              </span>
              {day.entries.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: "10px",
                    fontSize: "14px",
                  }}
                >
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                    {entry.label}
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
          ))}
        </div>
      )}
    </div>
  );
}
