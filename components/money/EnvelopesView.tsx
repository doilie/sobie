"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject, type ReactNode } from "react";
import {
  cardStyle,
  inputStyle,
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { HistoryList, type HistoryEntry } from "@/components/more/history-list";
import { Combobox, type ComboboxOption } from "@/components/shared/combobox";
import { useShell } from "@/components/shell/ShellContext";
import {
  moveBetweenAccounts,
  moveBetweenEnvelopes,
} from "@/lib/actions/envelopes";
import { addMoney, logSpend } from "@/lib/actions/transactions";

type AccountBalance = {
  accountId: string;
  accountName: string;
  currency: string;
  formattedBalance: string;
};

export type AccountOption = ComboboxOption & { currency: string };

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

type EnvelopeAmountFormState = {
  mode: Mode;
  accountId: string;
  amountText: string;
};

type MoveTab = "accounts" | "envelope";

type MoveFormState = {
  tab: MoveTab;
  fromAccountId: string;
  toAccountId: string;
  toEnvelopeId: string;
  accountId: string;
  amountText: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const iconButtonStyle = {
  ...secondaryButtonStyle,
  minHeight: "36px",
  width: "36px",
  padding: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      style={{ ...iconButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      {children}
    </button>
  );
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  "aria-hidden": true,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

function AddMoneyIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8M8 12h8" />
    </svg>
  );
}

function AddExpenseIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </svg>
  );
}

function MoveIcon() {
  return (
    <svg {...iconProps}>
      <path d="M7 7h10M7 7l3-3M7 7l3 3" />
      <path d="M17 17H7M17 17l-3-3M17 17l-3 3" />
    </svg>
  );
}

function ViewTransactionsIcon() {
  return (
    <svg {...iconProps}>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </svg>
  );
}

function EnvelopeAmountFields({
  initial,
  formRef,
  accounts,
  onModeChange,
}: {
  initial: EnvelopeAmountFormState;
  formRef: MutableRefObject<EnvelopeAmountFormState>;
  accounts: AccountOption[];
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
        Account
        <Combobox
          options={accounts}
          value={initial.accountId}
          onChange={(id) => {
            formRef.current.accountId = id;
          }}
        />
      </label>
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

function MoveFields({
  initial,
  formRef,
  envelopeAccounts,
  allAccounts,
  otherEnvelopes,
  accountsTabDisabled,
  envelopeTabDisabled,
  onTabChange,
}: {
  initial: MoveFormState;
  formRef: MutableRefObject<MoveFormState>;
  envelopeAccounts: AccountBalance[];
  allAccounts: ComboboxOption[];
  otherEnvelopes: ComboboxOption[];
  accountsTabDisabled: boolean;
  envelopeTabDisabled: boolean;
  onTabChange: (tab: MoveTab) => void;
}) {
  // The envelope already has money in "From account" (so only its own accounts qualify), but
  // "To account" can introduce a brand-new one, same as moveBetweenEnvelopes's account picker.
  const fromAccountOptions: ComboboxOption[] = envelopeAccounts.map((a) => ({
    id: a.accountId,
    name: a.accountName,
  }));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div
        role="tablist"
        aria-label="Move type"
        style={{ display: "flex", gap: "8px" }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={initial.tab === "accounts"}
          disabled={accountsTabDisabled}
          onClick={() => onTabChange("accounts")}
          style={{
            ...(initial.tab === "accounts"
              ? primaryButtonStyle
              : secondaryButtonStyle),
            opacity: accountsTabDisabled ? 0.5 : 1,
          }}
        >
          Between accounts
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={initial.tab === "envelope"}
          disabled={envelopeTabDisabled}
          onClick={() => onTabChange("envelope")}
          style={{
            ...(initial.tab === "envelope"
              ? primaryButtonStyle
              : secondaryButtonStyle),
            opacity: envelopeTabDisabled ? 0.5 : 1,
          }}
        >
          To envelope
        </button>
      </div>
      {initial.tab === "accounts" ? (
        <>
          <label style={labelStyle}>
            From account
            <Combobox
              options={fromAccountOptions}
              value={initial.fromAccountId}
              onChange={(id) => {
                formRef.current.fromAccountId = id;
              }}
            />
          </label>
          <label style={labelStyle}>
            To account
            <Combobox
              options={allAccounts}
              value={initial.toAccountId}
              onChange={(id) => {
                formRef.current.toAccountId = id;
              }}
            />
          </label>
        </>
      ) : (
        <>
          <label style={labelStyle}>
            To envelope
            <Combobox
              options={otherEnvelopes}
              value={initial.toEnvelopeId}
              onChange={(id) => {
                formRef.current.toEnvelopeId = id;
              }}
            />
          </label>
          <label style={labelStyle}>
            Account
            <Combobox
              options={fromAccountOptions}
              value={initial.accountId}
              onChange={(id) => {
                formRef.current.accountId = id;
              }}
            />
          </label>
        </>
      )}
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
  accounts,
  allEnvelopes,
  currencyDecimals,
}: {
  groups: EnvelopeGroup[];
  spendableEnvelopes: EnvelopeRow[];
  spendableTotal: string;
  accounts: AccountOption[];
  allEnvelopes: ComboboxOption[];
  currencyDecimals: Record<string, number>;
}) {
  const { openSheet, closeSheet, showToast } = useShell();
  const router = useRouter();
  const envelopeAmountFormRef = useRef<EnvelopeAmountFormState>({
    mode: "add_money",
    accountId: "",
    amountText: "",
  });
  const moveFormRef = useRef<MoveFormState>({
    tab: "accounts",
    fromAccountId: "",
    toAccountId: "",
    toEnvelopeId: "",
    accountId: "",
    amountText: "",
  });

  // T112: Add money/Add expense are now scoped to the envelope you tapped from, with an Account
  // dropdown (T105/T107's openAccountSheet was scoped to one pre-picked account and chip/row).
  function openEnvelopeAmountSheet(
    envelope: EnvelopeRow,
    mode: Mode,
    error?: string,
  ) {
    const prior = envelopeAmountFormRef.current;
    const accountId = envelope.accounts.some(
      (a) => a.accountId === prior.accountId,
    )
      ? prior.accountId
      : (envelope.accounts[0]?.accountId ?? accounts[0]?.id ?? "");
    envelopeAmountFormRef.current = {
      mode,
      accountId,
      amountText: prior.amountText,
    };
    openSheet({
      title: envelope.name,
      error,
      saveLabel: "Save",
      onSave: () => void handleEnvelopeAmountSave(envelope),
      children: (
        <EnvelopeAmountFields
          initial={envelopeAmountFormRef.current}
          formRef={envelopeAmountFormRef}
          accounts={accounts}
          onModeChange={(next) => openEnvelopeAmountSheet(envelope, next)}
        />
      ),
    });
  }

  async function handleEnvelopeAmountSave(envelope: EnvelopeRow) {
    const { mode, accountId, amountText } = envelopeAmountFormRef.current;
    const amountMajor = Number(amountText);
    if (!accountId || !Number.isFinite(amountMajor) || amountMajor <= 0) {
      openEnvelopeAmountSheet(
        envelope,
        mode,
        "Enter an account and a positive amount.",
      );
      return;
    }
    const account = accounts.find((a) => a.id === accountId);
    const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const result =
      mode === "add_money"
        ? await addMoney({
            envelopeId: envelope.id,
            accountId,
            amountMinor,
            occurredAt: today(),
          })
        : await logSpend({
            envelopeId: envelope.id,
            accountId,
            amountMinor,
            occurredAt: today(),
          });
    if (!result.ok) {
      openEnvelopeAmountSheet(envelope, mode, result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast(mode === "add_money" ? "Money added." : "Spending logged.");
  }

  // T112: one Move sheet with two tabs - "Between accounts" (new moveBetweenAccounts, EN-6) and
  // "To envelope" (existing moveBetweenEnvelopes, pre-filled from the row you tapped). Whichever
  // tab doesn't apply is disabled and the sheet opens on the other.
  function openMoveSheet(envelope: EnvelopeRow, tab?: MoveTab, error?: string) {
    const otherEnvelopes = allEnvelopes.filter((e) => e.id !== envelope.id);
    // "Between accounts" needs somewhere to move from (the envelope's own accounts) and
    // somewhere else in the household to send it to.
    const accountsTabDisabled =
      envelope.accounts.length === 0 || accounts.length < 2;
    const envelopeTabDisabled = otherEnvelopes.length === 0;
    const activeTab = tab ?? (accountsTabDisabled ? "envelope" : "accounts");

    const prior = moveFormRef.current;
    const defaultToAccountId =
      accounts.find((a) => a.id !== envelope.accounts[0]?.accountId)?.id ??
      accounts[0]?.id ??
      "";
    moveFormRef.current = {
      tab: activeTab,
      fromAccountId: envelope.accounts.some(
        (a) => a.accountId === prior.fromAccountId,
      )
        ? prior.fromAccountId
        : (envelope.accounts[0]?.accountId ?? ""),
      toAccountId: accounts.some((a) => a.id === prior.toAccountId)
        ? prior.toAccountId
        : defaultToAccountId,
      toEnvelopeId: otherEnvelopes.some((e) => e.id === prior.toEnvelopeId)
        ? prior.toEnvelopeId
        : (otherEnvelopes[0]?.id ?? ""),
      accountId: envelope.accounts.some((a) => a.accountId === prior.accountId)
        ? prior.accountId
        : (envelope.accounts[0]?.accountId ?? ""),
      amountText: prior.amountText,
    };

    openSheet({
      title: `Move money \u00b7 ${envelope.name}`,
      error,
      saveLabel: "Save",
      onSave: () => void handleMoveSave(envelope),
      children: (
        <MoveFields
          initial={moveFormRef.current}
          formRef={moveFormRef}
          envelopeAccounts={envelope.accounts}
          allAccounts={accounts}
          otherEnvelopes={otherEnvelopes}
          accountsTabDisabled={accountsTabDisabled}
          envelopeTabDisabled={envelopeTabDisabled}
          onTabChange={(next) => openMoveSheet(envelope, next)}
        />
      ),
    });
  }

  async function handleMoveSave(envelope: EnvelopeRow) {
    const {
      tab,
      fromAccountId,
      toAccountId,
      toEnvelopeId,
      accountId,
      amountText,
    } = moveFormRef.current;
    const amountMajor = Number(amountText);
    if (!Number.isFinite(amountMajor) || amountMajor <= 0) {
      openMoveSheet(envelope, tab, "Enter a positive amount.");
      return;
    }

    if (tab === "accounts") {
      if (!fromAccountId || !toAccountId) {
        openMoveSheet(envelope, tab, "Pick two accounts.");
        return;
      }
      const account = envelope.accounts.find(
        (a) => a.accountId === fromAccountId,
      );
      const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
      const amountMinor = Math.round(amountMajor * 10 ** decimals);
      const result = await moveBetweenAccounts({
        envelopeId: envelope.id,
        fromAccountId,
        toAccountId,
        amountMinor,
      });
      if (!result.ok) {
        openMoveSheet(envelope, tab, result.reason);
        return;
      }
    } else {
      if (!toEnvelopeId || !accountId) {
        openMoveSheet(envelope, tab, "Pick an envelope and an account.");
        return;
      }
      const account = envelope.accounts.find((a) => a.accountId === accountId);
      const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
      const amountMinor = Math.round(amountMajor * 10 ** decimals);
      const result = await moveBetweenEnvelopes({
        fromEnvelopeId: envelope.id,
        toEnvelopeId,
        accountId,
        amountMinor,
      });
      if (!result.ok) {
        openMoveSheet(envelope, tab, result.reason);
        return;
      }
    }
    closeSheet();
    router.refresh();
    showToast("Money moved.");
  }

  // T112: View transactions drops T105's per-account table (redundant now that accounts are
  // always visible as plain lines in the listing) and shows only the transaction list.
  function openDetail(envelope: EnvelopeRow) {
    openSheet({
      title: envelope.name,
      saveLabel: "Close",
      onSave: closeSheet,
      children:
        envelope.transactions.length === 0 ? (
          <p style={{ margin: 0, color: "#5B6661" }}>No transactions yet.</p>
        ) : (
          <HistoryList entries={envelope.transactions} />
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

      {/* T110: spendable envelopes are read-only here - no detail sheet, no per-account
          actions. Adding money or logging an expense against one still goes through this
          screen's Add money/Add expense buttons above. T116 moved this section to always be
          the first envelope group/section on the screen, ahead of the fund groups below. */}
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
              {group.envelopes.map((envelope) => {
                const moveDisabled =
                  (envelope.accounts.length === 0 || accounts.length < 2) &&
                  allEnvelopes.every((e) => e.id === envelope.id);
                return (
                  <div
                    key={envelope.id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    <div
                      style={{
                        ...cardStyle,
                        padding: "14px 16px",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "2px",
                          minWidth: 0,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{envelope.name}</span>
                        <span style={{ fontWeight: 700 }}>
                          {envelope.formattedBalance}
                        </span>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <IconButton
                          label={`Add money \u00b7 ${envelope.name}`}
                          onClick={() =>
                            openEnvelopeAmountSheet(envelope, "add_money")
                          }
                        >
                          <AddMoneyIcon />
                        </IconButton>
                        <IconButton
                          label={`Add expense \u00b7 ${envelope.name}`}
                          onClick={() =>
                            openEnvelopeAmountSheet(envelope, "spend")
                          }
                        >
                          <AddExpenseIcon />
                        </IconButton>
                        <IconButton
                          label={`Move money \u00b7 ${envelope.name}`}
                          disabled={moveDisabled}
                          onClick={() => openMoveSheet(envelope)}
                        >
                          <MoveIcon />
                        </IconButton>
                        <IconButton
                          label={`View transactions \u00b7 ${envelope.name}`}
                          onClick={() => openDetail(envelope)}
                        >
                          <ViewTransactionsIcon />
                        </IconButton>
                      </div>
                    </div>
                    {envelope.accounts.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "4px",
                          paddingLeft: "6px",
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
                            }}
                          >
                            <span>{account.accountName}</span>
                            <span>{account.formattedBalance}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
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
