import type { ReactNode } from "react";
import { cardStyle } from "@/components/money/styles";

export type CoverageTotals = { ready: number; future: number; none: number };

const COVERAGE_COLOR = {
  ready: "#1D9E75",
  future: "transparent",
  none: "repeating-linear-gradient(135deg, #D9604A 0 4px, #F3B3A6 4px 8px)",
} as const;
const COVERAGE_BORDER = {
  ready: "none",
  future: "2px solid #1D9E75",
  none: "none",
} as const;

// CC-6, CC-7, CC-8: the segmented coverage bar shared by a billed ("Statements to pay") and a
// building-up row - ready (in an account/envelope now), future (a card budget not yet in the
// bank) and not allocated (CC-8 blocks Mark as paid while this is non-zero).
export function CoverageBar({ totals }: { totals: CoverageTotals }) {
  const segments = (["ready", "future", "none"] as const).filter(
    (k) => totals[k] > 0,
  );
  if (segments.length === 0) return null;
  return (
    <div
      role="img"
      aria-label={`Ready ${totals.ready}, future budget ${totals.future}, not allocated ${totals.none}`}
      style={{ display: "flex", gap: "3px", height: "8px" }}
    >
      {segments.map((k) => (
        <div
          key={k}
          style={{
            flex: `${totals[k]} 1 0`,
            minWidth: "6px",
            borderRadius: "4px",
            boxSizing: "border-box",
            background: COVERAGE_COLOR[k],
            border: COVERAGE_BORDER[k],
          }}
        />
      ))}
    </div>
  );
}

export type DueTone = "ok" | "soon" | "late";

const DUE_TONE_STYLE: Record<DueTone, { background: string; color: string }> = {
  ok: { background: "#E7F2EC", color: "#135E4B" },
  soon: { background: "#FFF1CC", color: "#7A5300" },
  late: { background: "#FCE4DE", color: "#9B2C14" },
};

export function StatementRow({
  cardName,
  subtitle,
  totalFormatted,
  dueText,
  dueTone,
  coverage,
  notAllocatedFormatted,
  actions,
}: {
  cardName: string;
  subtitle: string;
  totalFormatted: string;
  dueText: string;
  dueTone: DueTone;
  coverage: CoverageTotals;
  notAllocatedFormatted: string | null;
  actions?: ReactNode;
}) {
  const tone = DUE_TONE_STYLE[dueTone];
  return (
    <div
      style={{
        ...cardStyle,
        padding: "14px 16px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span style={{ fontSize: "15px", fontWeight: 700 }}>{cardName}</span>
          <span style={{ fontSize: "12px", color: "#5B6661" }}>{subtitle}</span>
        </div>
        <span
          style={{
            fontFamily: "'Fredoka', Inter, sans-serif",
            fontSize: "18px",
            fontWeight: 600,
          }}
        >
          {totalFormatted}
        </span>
      </div>
      <span
        style={{
          alignSelf: "flex-start",
          padding: "4px 10px",
          borderRadius: "999px",
          fontSize: "12px",
          fontWeight: 700,
          ...tone,
        }}
      >
        {dueText}
      </span>
      <CoverageBar totals={coverage} />
      {notAllocatedFormatted && (
        <span style={{ fontSize: "12px", fontWeight: 700, color: "#9B2C14" }}>
          {notAllocatedFormatted} not allocated · Allocate first
        </span>
      )}
      {actions}
    </div>
  );
}
