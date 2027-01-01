import type { CSSProperties } from "react";

// T066: "colour legend behind an i button" - a native <details> needs no client JS for the
// toggle, matching the rest of this page (server-rendered, no interactivity yet - T067 adds the
// Allocate/Mark as paid actions).
export function CoverageLegend() {
  const rows: { label: string; swatch: CSSProperties }[] = [
    {
      label: "Ready - in an account or envelope now",
      swatch: { background: "#4F8F52" },
    },
    {
      label: "Future budget - from a payroll not in the bank yet",
      swatch: { background: "transparent", border: "2px solid #4F8F52" },
    },
    {
      label: "Not allocated - nothing set aside yet",
      swatch: {
        background:
          "repeating-linear-gradient(135deg, #C15B43 0 4px, #F6E2DB 4px 8px)",
      },
    },
  ];
  return (
    <details>
      <summary
        style={{
          cursor: "pointer",
          fontSize: "13px",
          fontWeight: 600,
          color: "#8A8F8B",
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
        }}
        aria-label="What do the colours mean?"
      >
        <span
          style={{
            width: "18px",
            height: "18px",
            borderRadius: "999px",
            border: "1.5px solid #8A8F8B",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "11px",
            fontStyle: "italic",
          }}
        >
          i
        </span>
        What do the colours mean?
      </summary>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          paddingTop: "10px",
        }}
      >
        {rows.map((row) => (
          <div
            key={row.label}
            style={{ display: "flex", alignItems: "center", gap: "8px" }}
          >
            <span
              style={{
                width: "28px",
                height: "10px",
                borderRadius: "4px",
                boxSizing: "border-box",
                flexShrink: 0,
                ...row.swatch,
              }}
            />
            <span style={{ fontSize: "13px", color: "#3A3630" }}>
              {row.label}
            </span>
          </div>
        ))}
      </div>
    </details>
  );
}
