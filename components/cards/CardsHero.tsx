export type CardsHeroLine = { label: string; value: string };

// T066: the rust hero (secColors.Rust in the prototype) - Total balance plus a line per payroll
// funding a card budget (Left/Used) and the envelope/outside and not-allocated totals.
export function CardsHero({
  totalFormatted,
  lines,
}: {
  totalFormatted: string;
  lines: CardsHeroLine[];
}) {
  return (
    <div
      style={{
        borderRadius: "24px",
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        background: "#B3472B",
        color: "#FFFFFF",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        <span
          style={{
            fontSize: "13px",
            fontWeight: 600,
            color: "rgba(255,255,255,0.85)",
          }}
        >
          Total balance
        </span>
        <span
          style={{
            fontFamily: "'Fredoka', Inter, sans-serif",
            fontSize: "30px",
            fontWeight: 600,
          }}
        >
          {totalFormatted}
        </span>
      </div>
      {lines.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px" }}>
          {lines.map((line, i) => (
            <div
              key={i}
              style={{ display: "flex", flexDirection: "column", gap: "2px" }}
            >
              <span
                style={{ fontSize: "12px", color: "rgba(255,255,255,0.75)" }}
              >
                {line.label}
              </span>
              <span style={{ fontSize: "15px", fontWeight: 700 }}>
                {line.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
