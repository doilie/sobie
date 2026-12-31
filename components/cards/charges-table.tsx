"use client";

import { useState } from "react";
import { cardStyle, secondaryButtonStyle } from "@/components/money/styles";

export type ChargeRow = {
  id: string;
  cardId: string;
  cardName: string;
  chargedOn: string;
  description: string;
  amountFormatted: string;
  repeatLabel: string | null;
  paySourceLabel: string;
};

export type CardOption = { id: string; name: string };

// A flat, filterable browse of every card charge ever logged (not just unpaid statements) -
// each statement's own CSV export (CC-10) is the per-period, reconciliation-ready view; this is
// just "what did I charge, on which card."
export function ChargesTable({
  charges,
  cards,
}: {
  charges: ChargeRow[];
  cards: CardOption[];
}) {
  const [cardId, setCardId] = useState<string>("all");
  const filtered =
    cardId === "all" ? charges : charges.filter((c) => c.cardId === cardId);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div
        role="tablist"
        aria-label="Filter by card"
        style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={cardId === "all"}
          onClick={() => setCardId("all")}
          style={{
            ...secondaryButtonStyle,
            ...(cardId === "all" ? { fontWeight: 700 } : {}),
          }}
        >
          All cards
        </button>
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={cardId === c.id}
            onClick={() => setCardId(c.id)}
            style={{
              ...secondaryButtonStyle,
              ...(cardId === c.id ? { fontWeight: 700 } : {}),
            }}
          >
            {c.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: "#5B6661", fontSize: "13px", margin: 0 }}>
          No charges yet.
        </p>
      ) : (
        <div style={{ ...cardStyle, padding: 0, overflow: "hidden" }}>
          {filtered.map((c, i) => (
            <div
              key={c.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "12px",
                padding: "12px 16px",
                borderTop: i === 0 ? "none" : "1px solid #E5E0D8",
              }}
            >
              <div
                style={{ display: "flex", flexDirection: "column", gap: "2px" }}
              >
                <span style={{ fontSize: "14px", fontWeight: 600 }}>
                  {c.description}
                </span>
                <span style={{ fontSize: "12px", color: "#5B6661" }}>
                  {c.chargedOn} · {c.cardName} · {c.paySourceLabel}
                  {c.repeatLabel ? ` · ${c.repeatLabel}` : ""}
                </span>
              </div>
              <span style={{ fontSize: "14px", fontWeight: 600 }}>
                {c.amountFormatted}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
