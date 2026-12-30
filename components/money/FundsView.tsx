import { cardStyle } from "@/components/money/styles";

type EnvelopeRow = {
  id: string;
  name: string;
  perAccount: string; // e.g. "BDO Optimum ₱25,000.00, BPI ₱40,000.00" (EN-1)
  formattedBalance: string;
};

export type FundGroup = {
  id: string;
  name: string;
  formattedTotal: string;
  envelopes: EnvelopeRow[];
};

export function FundsView({ groups }: { groups: FundGroup[] }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      <h1
        style={{
          fontFamily: "'Fredoka', Inter, sans-serif",
          fontSize: "24px",
          margin: 0,
        }}
      >
        Funds
      </h1>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {groups.map((group) => (
          <div
            key={group.id}
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>
              {group.name} · {group.formattedTotal}
            </h2>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "10px" }}
            >
              {group.envelopes.map((envelope) => (
                <div
                  key={envelope.id}
                  style={{
                    ...cardStyle,
                    padding: "14px 16px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{envelope.name}</span>
                    <span style={{ fontWeight: 700 }}>
                      {envelope.formattedBalance}
                    </span>
                  </div>
                  <span style={{ fontSize: "12px", color: "#5B6661" }}>
                    {envelope.perAccount || "Empty"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && (
          <p style={{ color: "#5B6661" }}>No funds yet.</p>
        )}
      </div>
    </div>
  );
}
