"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import { useShell } from "@/components/shell/ShellContext";
import {
  LIQUIDITY_LABEL,
  cardStyle,
  inputStyle,
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import {
  createAccount,
  createBank,
  type CreateAccountInput,
} from "@/lib/actions/accounts";
import type { Liquidity } from "@/lib/engine/ledger";

type AccountRow = {
  id: string;
  name: string;
  liquidity: Liquidity;
  formattedBalance: string;
};

export type BankGroup = { id: string; name: string; accounts: AccountRow[] };

export function AccountFields({
  initial,
  banks,
  currencies,
  formRef,
}: {
  initial: CreateAccountInput;
  banks: { id: string; name: string }[];
  currencies: string[];
  formRef: MutableRefObject<CreateAccountInput>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Name
        <input
          style={inputStyle}
          autoFocus
          defaultValue={initial.name}
          onChange={(e) => {
            formRef.current.name = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Bank
        <select
          style={inputStyle}
          defaultValue={initial.bankId}
          onChange={(e) => {
            formRef.current.bankId = e.target.value;
          }}
        >
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <label style={labelStyle}>
        Currency
        <select
          style={inputStyle}
          defaultValue={initial.currency}
          onChange={(e) => {
            formRef.current.currency = e.target.value;
          }}
        >
          {currencies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label style={labelStyle}>
        Type
        <select
          style={inputStyle}
          defaultValue={initial.liquidity}
          onChange={(e) => {
            formRef.current.liquidity = e.target
              .value as CreateAccountInput["liquidity"];
          }}
        >
          <option value="liquid">Liquid</option>
          <option value="long_term">Long-Term</option>
          <option value="invested">Invested</option>
        </select>
      </label>
    </div>
  );
}

export function AccountsView({
  bankGroups,
  banks,
  currencies,
}: {
  bankGroups: BankGroup[];
  banks: { id: string; name: string }[];
  currencies: string[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<CreateAccountInput>({
    bankId: "",
    name: "",
    currency: "",
    liquidity: "liquid",
  });
  const bankNameRef = useRef("");

  function bankSheetFields(error?: string) {
    return {
      title: "Add bank",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveBank(),
      children: (
        <label style={labelStyle}>
          Name
          <input
            style={inputStyle}
            autoFocus
            defaultValue={bankNameRef.current}
            onChange={(e) => {
              bankNameRef.current = e.target.value;
            }}
          />
        </label>
      ),
    };
  }

  function openBankSheet() {
    bankNameRef.current = "";
    openSheet(bankSheetFields());
  }

  async function handleSaveBank() {
    const result = await createBank({ name: bankNameRef.current });
    if (!result.ok) {
      openSheet(bankSheetFields(result.reason));
      return;
    }
    closeSheet();
    showToast("Bank added.");
    router.refresh();
  }

  function accountSheetFields(error?: string) {
    return {
      title: "Add account",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveAccount(),
      children: (
        <AccountFields
          initial={formRef.current}
          banks={banks}
          currencies={currencies}
          formRef={formRef}
        />
      ),
    };
  }

  function openAccountSheet() {
    if (banks.length === 0) {
      openSheet({
        title: "Add account",
        saveLabel: "Add a bank first",
        onSave: openBankSheet,
        children: (
          <p style={{ color: "#5B6661", margin: 0 }}>
            Add a bank before you can add an account.
          </p>
        ),
      });
      return;
    }
    // banks/currencies only exist as of the most recent server fetch, so the ref has to be
    // re-seeded here rather than at useRef() time, when neither list may have had any rows yet.
    formRef.current = {
      bankId: banks[0].id,
      name: "",
      currency: currencies[0] ?? "",
      liquidity: "liquid",
    };
    openSheet(accountSheetFields());
  }

  async function handleSaveAccount() {
    const result = await createAccount(formRef.current);
    if (!result.ok) {
      openSheet(accountSheetFields(result.reason));
      return;
    }
    closeSheet();
    showToast("Account added.");
    router.refresh();
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "18px",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <h1
          style={{
            fontFamily: "'Fredoka', Inter, sans-serif",
            fontSize: "24px",
            margin: 0,
          }}
        >
          Accounts
        </h1>
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            onClick={openBankSheet}
            style={secondaryButtonStyle}
          >
            + Add bank
          </button>
          <button
            type="button"
            onClick={() => openAccountSheet()}
            style={primaryButtonStyle}
          >
            + Add account
          </button>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {bankGroups.map((bank) => (
          <div
            key={bank.id}
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <h2 style={{ fontSize: "15px", fontWeight: 700, margin: 0 }}>
              {bank.name}
            </h2>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "10px" }}
            >
              {bank.accounts.map((a) => (
                <div
                  key={a.id}
                  style={{
                    ...cardStyle,
                    padding: "14px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{a.name}</span>
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <span style={{ fontSize: "12px", color: "#5B6661" }}>
                      {LIQUIDITY_LABEL[a.liquidity]}
                    </span>
                    <span style={{ fontWeight: 700 }}>
                      {a.formattedBalance}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
        {bankGroups.length === 0 && (
          <p style={{ color: "#5B6661" }}>No accounts with a balance yet.</p>
        )}
      </div>
    </div>
  );
}
