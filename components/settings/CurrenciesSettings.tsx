"use client";

import { useRouter } from "next/navigation";
import { useRef, type CSSProperties, type MutableRefObject } from "react";
import { useShell } from "@/components/shell/ShellContext";
import {
  deleteCurrency,
  upsertCurrency,
  type UpsertCurrencyInput,
} from "@/lib/actions/currencies";

type CurrencyRow = {
  code: string;
  symbol: string;
  rate_to_base_micro: number;
  decimals: number;
};

const inputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  borderRadius: "14px",
  border: "1px solid #DAD6CB",
  fontSize: "15px",
  fontFamily: "inherit",
};

const labelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  fontSize: "13px",
  fontWeight: 600,
  color: "#5B6661",
};

function toFormInput(row: CurrencyRow): UpsertCurrencyInput {
  return {
    code: row.code,
    symbol: row.symbol,
    rate: row.rate_to_base_micro / 1_000_000,
    decimals: row.decimals,
  };
}

function CurrencyFields({
  initial,
  isNew,
  formRef,
}: {
  initial: UpsertCurrencyInput;
  isNew: boolean;
  formRef: MutableRefObject<UpsertCurrencyInput>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Code
        <input
          style={inputStyle}
          defaultValue={initial.code}
          disabled={!isNew}
          maxLength={8}
          onChange={(e) => {
            formRef.current.code = e.target.value.toUpperCase();
          }}
        />
      </label>
      <label style={labelStyle}>
        Symbol
        <input
          style={inputStyle}
          defaultValue={initial.symbol}
          maxLength={4}
          onChange={(e) => {
            formRef.current.symbol = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Rate to PHP
        <input
          style={inputStyle}
          type="number"
          step="0.000001"
          defaultValue={initial.rate}
          onChange={(e) => {
            formRef.current.rate = Number(e.target.value);
          }}
        />
      </label>
      <label style={labelStyle}>
        Decimals
        <select
          style={inputStyle}
          defaultValue={initial.decimals}
          onChange={(e) => {
            formRef.current.decimals = Number(e.target.value);
          }}
        >
          {[0, 1, 2, 3].map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function CurrenciesSettings({
  initialCurrencies,
}: {
  initialCurrencies: CurrencyRow[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<UpsertCurrencyInput>({
    code: "",
    symbol: "",
    rate: 1,
    decimals: 2,
  });

  function openSheetFor(
    initial: UpsertCurrencyInput,
    isNew: boolean,
    error?: string,
  ) {
    formRef.current = initial;
    openSheet({
      title: isNew ? "Add currency" : `Edit ${initial.code}`,
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(isNew),
      onDelete: isNew
        ? undefined
        : () => void handleDelete(initial.code, isNew),
      deleteLabel: "Delete currency",
      children: (
        <CurrencyFields initial={initial} isNew={isNew} formRef={formRef} />
      ),
    });
  }

  async function handleSave(isNew: boolean) {
    const result = await upsertCurrency(formRef.current);
    if (!result.ok) {
      openSheetFor(formRef.current, isNew, result.reason);
      return;
    }
    closeSheet();
    showToast("Currency saved.");
    router.refresh();
  }

  async function handleDelete(code: string, isNew: boolean) {
    const result = await deleteCurrency({ currencyCode: code });
    if (!result.ok) {
      openSheetFor(formRef.current, isNew, result.reason);
      return;
    }
    closeSheet();
    showToast("Currency deleted.");
    router.refresh();
  }

  return (
    <div
      style={{
        padding: "24px",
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
        }}
      >
        <h1
          style={{
            fontFamily: "'Fredoka', Inter, sans-serif",
            fontSize: "24px",
            margin: 0,
          }}
        >
          Currencies
        </h1>
        <button
          type="button"
          onClick={() =>
            openSheetFor({ code: "", symbol: "", rate: 1, decimals: 2 }, true)
          }
          style={{
            border: 0,
            borderRadius: "999px",
            padding: "10px 18px",
            background: "#F2B544",
            color: "#1B1B1F",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Add currency
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {initialCurrencies.map((c) => (
          <button
            key={c.code}
            type="button"
            onClick={() => openSheetFor(toFormInput(c), false)}
            style={{
              textAlign: "left",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "14px 16px",
              borderRadius: "24px",
              border: "1px solid #ECE7DC",
              background: "#FFFFFF",
              cursor: "pointer",
            }}
          >
            <span style={{ fontWeight: 700 }}>
              {c.symbol} {c.code}
            </span>
            <span style={{ color: "#5B6661", fontSize: "13px" }}>
              {c.decimals} decimals · 1 {c.code} = ₱
              {(c.rate_to_base_micro / 1_000_000).toFixed(4)}
            </span>
          </button>
        ))}
        {initialCurrencies.length === 0 && (
          <p style={{ color: "#5B6661" }}>
            No currencies yet. Add one to get started.
          </p>
        )}
      </div>
    </div>
  );
}
