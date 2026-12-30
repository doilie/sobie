import { cardStyle } from "@/components/money/styles";

export type SpendableEnvelopeTile = {
  id: string;
  name: string;
  formattedBalance: string;
  perAccount: string; // e.g. "BDO Optimum ₱1,650.00, Wallet ₱750.00" (EN-1)
  pending: boolean; // SP-2
  startsOnLabel?: string;
};

export function EnvelopeTiles({
  envelopes,
}: {
  envelopes: SpendableEnvelopeTile[];
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>
        Spendable envelopes
      </h2>
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {envelopes.map((envelope) => (
          <div
            key={envelope.id}
            style={{
              ...cardStyle,
              padding: "14px 16px",
              display: "flex",
              flexDirection: "column",
              gap: "4px",
              opacity: envelope.pending ? 0.6 : 1,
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
              {envelope.pending
                ? `Starts ${envelope.startsOnLabel}`
                : envelope.perAccount || "Empty"}
            </span>
          </div>
        ))}
        {envelopes.length === 0 && (
          <p style={{ color: "#5B6661" }}>No spendable envelopes yet.</p>
        )}
      </div>
    </div>
  );
}
