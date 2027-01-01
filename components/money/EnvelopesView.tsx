"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  cardStyle,
  inputStyle,
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { HistoryList, type HistoryEntry } from "@/components/more/history-list";
import { useShell } from "@/components/shell/ShellContext";
import { addMoney, logSpend } from "@/lib/actions/transactions";

type AccountBalance = {
  accountId: string;
  accountName: string;
  currency: string;
  formattedBalance: string;
};

export type EnvelopeRow = {
  id: string;
  name: string;
  transactions: HistoryEntry[];
  accounts: AccountBalance[];
  formattedBalance: string;
};

export type EnvelopeGroup = {
  id: string;
  name: string;
  formattedTotal: string;
  envelopes: EnvelopeRow[];
};

type Mode = "add_money" | "spend";

type AmountFormState = {
  mode: Mode;
  amountText: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function AmountFields({
  initial,
  formRef,
  onModeChange,
}: {
  initial: AmountFormState;
  formRef: MutableRefObject<AmountFormState>;
  onModeChange: (mode: Mode) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div
        role="tablist"
        aria-label="Transaction type"
        style={{ display: "flex", gap: "8px" }}
      >
        {(["add_money", "spend"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={initial.mode === mode}
            onClick={() => onModeChange(mode)}
            style={
              initial.mode === mode ? primaryButtonStyle : secondaryButtonStyle
            }
          >
            {mode === "spend" ? "Add expense" : "Add money"}
          </button>
        ))}
      </div>
      <label style={labelStyle}>
        Amount
        <input
          style={inputStyle}
          type="number"
          step="0.01"
          min="0"
          inputMode="decimal"
          defaultValue={initial.amountText}
          onChange={(e) => {
            formRef.current.amountText = e.target.value;
          }}
        />
      </label>
    </div>
  );
}

export function EnvelopesView({
  groups,
  spendableEnvelopes,
  spendableTotal,
  currencyDecimals,
}: {
  groups: EnvelopeGroup[];
  spendableEnvelopes: EnvelopeRow[];
  spendableTotal: string;
  currencyDecimals: Record<string, number>;
}) {
  const { openSheet, closeSheet, showToast } = useShell();
  const router = useRouter();
  const accountFormRef = useRef<AmountFormState>({
    mode: "add_money",
    amountText: "",
  });

  // T105/T107: a per-account row - shown both as a chip under the envelope in the group listing
  // and inside the envelope's detail sheet - opens a small sheet scoped to that specific
  // envelope+account, instead of the main Add money/Move money actions' full envelope/account
  // comboboxes, since there's nothing left to pick.
  function openAccountSheet(
    envelope: EnvelopeRow,
    account: AccountBalance,
    mode: Mode,
    error?: string,
  ) {
    accountFormRef.current = {
      mode,
      amountText: accountFormRef.current.amountText,
    };
    openSheet({
      title: `${account.accountName} \u00b7 ${envelope.name}`,
      error,
      saveLabel: "Save",
      onSave: () => void handleAccountSave(envelope, account),
      children: (
        <AmountFields
          initial={accountFormRef.current}
          formRef={accountFormRef}
          onModeChange={(next) => openAccountSheet(envelope, account, next)}
        />
      ),
    });
  }

  async function handleAccountSave(
    envelope: EnvelopeRow,
    account: AccountBalance,
  ) {
    const { mode, amountText } = accountFormRef.current;
    const amountMajor = Number(amountText);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      openAccountSheet(envelope, account, mode, "Enter a positive amount.");
      return;
    }
    const decimals = currencyDecimals[account.currency] ?? 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const result =
      mode === "add_money"
        ? await addMoney({
            envelopeId: envelope.id,
            accountId: account.accountId,
            amountMinor,
            occurredAt: today(),
          })
        : await logSpend({
            envelopeId: envelope.id,
            accountId: account.accountId,
            amountMinor,
            occurredAt: today(),
          });
    if (!result.ok) {
      openAccountSheet(envelope, account, mode, result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast(mode === "add_money" ? "Money added." : "Spending logged.");
  }

  function openDetail(envelope: EnvelopeRow) {
    openSheet({
      title: envelope.name,
      saveLabel: "Close",
      onSave: closeSheet,
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {envelope.accounts.length > 0 && (
            <div
              style={{ display: "flex", flexDirection: "column", gap: "8px" }}
            >
              <span
                style={{ fontSize: "12px", fontWeight: 700, color: "#5B6661" }}
              >
                By account
              </span>
              <div style={{ ...cardStyle, padding: "0 16px" }}>
                {envelope.accounts.map((account, index) => (
                  <button
                    key={account.accountId}
                    type="button"
                    onClick={() =>
                      openAccountSheet(envelope, account, "add_money")
                    }
                    style={{
                      width: "100%",
                      border: 0,
                      background: "transparent",
                      textAlign: "left",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "12px 0",
                      borderTop: index > 0 ? "1px solid #ECE7DC" : undefined,
                      font: "inherit",
                      color: "inherit",
                    }}
                  >
                    <span>{account.accountName}</span>
                    <span style={{ fontWeight: 700 }}>
                      {account.formattedBalance}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {envelope.transactions.length === 0 ? (
            <p style={{ margin: 0, color: "#5B6661" }}>No transactions yet.</p>
          ) : (
            <HistoryList entries={envelope.transactions} />
          )}
        </div>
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
                <div
                  key={envelope.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => openDetail(envelope)}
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
                  {envelope.accounts.length > 0 && (
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "6px",
                        paddingLeft: "6px",
                      }}
                    >
                      {envelope.accounts.map((account) => (
                        <button
                          key={account.accountId}
                          type="button"
                          onClick={() =>
                            openAccountSheet(envelope, account, "add_money")
                          }
                          style={{
                            ...secondaryButtonStyle,
                            minHeight: "auto",
                            padding: "6px 12px",
                            fontSize: "13px",
                            display: "flex",
                            gap: "6px",
                            alignItems: "center",
                          }}
                        >
                          <span>{account.accountName}</span>
                          <span style={{ fontWeight: 700 }}>
                            {account.formattedBalance}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        {groups.length === 0 && (
          <p style={{ color: "#5B6661" }}>No envelopes yet.</p>
        )}
      </div>

      {/* T110: spendable envelopes are read-only here - no detail sheet, no per-account
          actions. Adding money or logging an expense against one still goes through this
          screen's Add money/Add expense buttons above. */}
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>
          Spendable · {spendableTotal}
        </h2>
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {spendableEnvelopes.map((envelope) => (
            <div
              key={envelope.id}
              style={{
                ...cardStyle,
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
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
              {envelope.accounts.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  {envelope.accounts.map((account) => (
                    <div
                      key={account.accountId}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "13px",
                        color: "#5B6661",
                        paddingLeft: "6px",
                      }}
                    >
                      <span>{account.accountName}</span>
                      <span>{account.formattedBalance}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {spendableEnvelopes.length === 0 && (
            <p style={{ color: "#5B6661" }}>No spendable envelopes yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
