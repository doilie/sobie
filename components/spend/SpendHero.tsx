export type SpendHeroData = {
  mood: "happy" | "worried";
  perDayFormatted: string;
  periodLabel: string;
  daysElapsed: number;
  daysTotal: number;
  nextPeriod: { perDayFormatted: string; periodLabel: string } | null;
};

const MOOD_INK: Record<SpendHeroData["mood"], string> = {
  happy: "#2A6350",
  worried: "#8C4030",
};

const MOOD_LABEL: Record<SpendHeroData["mood"], string> = {
  happy: "Feeling good",
  worried: "Tight for the rest of this period",
};

// A simplified version of the prototype's envelope-face mascot (project/Main.dc.html's
// `homeHero`): a fixed envelope + eyes, with the mouth and brows swapped per mood.
function MoodFace({ mood }: { mood: SpendHeroData["mood"] }) {
  const mouth = mood === "happy" ? "M23 40q9 7 18 0" : "M23 42q9 -7 18 0";
  const brows =
    mood === "happy"
      ? "M17 27q6 -3 12 0 M35 27q6 -3 12 0"
      : "M17 26l12 5 M47 26l-12 5";
  return (
    <svg
      width="56"
      height="51"
      viewBox="0 0 64 58"
      aria-hidden="true"
      style={{ flexShrink: 0, transform: "rotate(-6deg)" }}
    >
      <rect x="3" y="8" width="58" height="44" rx="12" fill="#FAF7F8" />
      <path
        d="M7 13l25 18 25-18"
        fill="none"
        stroke={MOOD_INK[mood]}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.35"
      />
      <circle cx="23" cy="34" r="3.4" fill="#2A2730" />
      <circle cx="41" cy="34" r="3.4" fill="#2A2730" />
      <circle cx="17" cy="41" r="3" fill="#FFB4A2" />
      <circle cx="47" cy="41" r="3" fill="#FFB4A2" />
      <path
        d={mouth}
        fill="none"
        stroke="#2A2730"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d={brows}
        fill="none"
        stroke="#2A2730"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Current-period-only projection (days elapsed vs. days left at today's per-day rate); once
// T044 builds planRollover this can extend into the next period's projected rate too.
function ProjectionBar({
  daysElapsed,
  daysTotal,
}: {
  daysElapsed: number;
  daysTotal: number;
}) {
  const pct =
    daysTotal > 0 ? Math.min(100, (daysElapsed / daysTotal) * 100) : 0;
  return (
    <div
      role="img"
      aria-label={`${daysElapsed} of ${daysTotal} days into this period`}
      style={{
        height: "10px",
        borderRadius: "999px",
        background: "rgba(255,255,255,0.22)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          width: `${pct}%`,
          height: "100%",
          borderRadius: "999px",
          background: "#FFFFFF",
        }}
      />
    </div>
  );
}

export function SpendHero({ data }: { data: SpendHeroData }) {
  return (
    <div
      style={{
        borderRadius: "24px",
        padding: "20px",
        display: "flex",
        flexDirection: "column",
        gap: "14px",
        background: MOOD_INK[data.mood],
        color: "#FFFFFF",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <MoodFace mood={data.mood} />
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span
            style={{
              fontSize: "15px",
              fontWeight: 600,
              color: "rgba(255,255,255,0.9)",
            }}
          >
            {MOOD_LABEL[data.mood]}
          </span>
          <span style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
            <span
              style={{
                fontFamily: "'Fredoka', Inter, sans-serif",
                fontSize: "30px",
                fontWeight: 600,
              }}
            >
              {data.perDayFormatted}
            </span>
            <span
              style={{
                fontSize: "16px",
                fontWeight: 700,
                color: "rgba(255,255,255,0.75)",
              }}
            >
              /day
            </span>
          </span>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <ProjectionBar
          daysElapsed={data.daysElapsed}
          daysTotal={data.daysTotal}
        />
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            color: "rgba(255,255,255,0.75)",
          }}
        >
          {data.periodLabel}
        </span>
      </div>
      {data.nextPeriod ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: "8px",
            paddingTop: "10px",
            borderTop: "1px solid rgba(255,255,255,0.22)",
          }}
        >
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: "rgba(255,255,255,0.75)",
            }}
          >
            Then {data.nextPeriod.periodLabel}
          </span>
          <span
            style={{
              fontFamily: "'Fredoka', Inter, sans-serif",
              fontSize: "16px",
              fontWeight: 600,
            }}
          >
            {data.nextPeriod.perDayFormatted}
            <span
              style={{
                fontSize: "12px",
                fontWeight: 700,
                color: "rgba(255,255,255,0.75)",
              }}
            >
              /day
            </span>
          </span>
        </div>
      ) : null}
    </div>
  );
}
