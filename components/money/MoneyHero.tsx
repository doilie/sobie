import { LIQUIDITY_LABEL, cardStyle } from "@/components/money/styles";

// Shared between the Accounts and Envelopes screens (prototype's project/Main.dc.html rendered
// the same hero regardless of s.view, before T103 split them into separate top-level tabs) so
// the overall total stays visible while the list below it switches between grouping by bank and
// grouping by fund (EN-5).
export function MoneyHero({
  totals,
  total,
}: {
  totals: { liquid: string; long_term: string; invested: string };
  total: string;
}) {
  return (
    <div
      style={{
        ...cardStyle,
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      <span style={{ fontSize: "13px", color: "#5B6661", fontWeight: 600 }}>
        Total in pesos
      </span>
      <span
        style={{
          fontFamily: "'Fredoka', Inter, sans-serif",
          fontSize: "30px",
          fontWeight: 600,
        }}
      >
        {total}
      </span>
      <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
        {(["liquid", "long_term", "invested"] as const).map((k) => (
          <div
            key={k}
            style={{ display: "flex", flexDirection: "column", gap: "2px" }}
          >
            <span style={{ fontSize: "12px", color: "#5B6661" }}>
              {LIQUIDITY_LABEL[k]}
            </span>
            <span style={{ fontSize: "15px", fontWeight: 700 }}>
              {totals[k]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
