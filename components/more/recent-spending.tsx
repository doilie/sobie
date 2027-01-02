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

// T114: this used to sit on Spend with a "See all" link to here, the History screen - folded in
// directly now that both live in the same place, above the full searchable list below it.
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
      <h2 style={{ margin: 0, fontSize: "15px", fontWeight: 700 }}>
        Recent spending
      </h2>
      {days.length === 0 ? (
        <p style={{ margin: 0, color: "#8A8F8B" }}>No spending yet.</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {days.map((day) => (
            <div
              key={day.dateLabel}
              style={{ display: "flex", flexDirection: "column", gap: "6px" }}
            >
              <span
                style={{ fontSize: "12px", fontWeight: 700, color: "#8A8F8B" }}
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
                      color: entry.negative ? "#3C3942" : "#2A6350",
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
