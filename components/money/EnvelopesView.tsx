"use client";

import { cardStyle } from "@/components/money/styles";
import { HistoryList, type HistoryEntry } from "@/components/more/history-list";
import { useShell } from "@/components/shell/ShellContext";

type EnvelopeRow = {
  id: string;
  name: string;
  expenses: HistoryEntry[];
  formattedBalance: string;
};

export type EnvelopeGroup = {
  id: string;
  name: string;
  formattedTotal: string;
  envelopes: EnvelopeRow[];
};

export function EnvelopesView({ groups }: { groups: EnvelopeGroup[] }) {
  const { openSheet, closeSheet } = useShell();

  function openExpenses(envelope: EnvelopeRow) {
    openSheet({
      title: envelope.name,
      saveLabel: "Close",
      onSave: closeSheet,
      children:
        envelope.expenses.length === 0 ? (
          <p style={{ margin: 0, color: "#5B6661" }}>No expenses yet.</p>
        ) : (
          <HistoryList entries={envelope.expenses} />
        ),
    });
  }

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
        Envelopes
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
                <button
                  key={envelope.id}
                  type="button"
                  onClick={() => openExpenses(envelope)}
                  style={{
                    ...cardStyle,
                    padding: "14px 16px",
                    textAlign: "left",
                    cursor: "pointer",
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
                </button>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && (
          <p style={{ color: "#5B6661" }}>No envelopes yet.</p>
        )}
      </div>
    </div>
  );
}
