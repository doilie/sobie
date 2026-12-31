"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  inputStyle,
  labelStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { Combobox, type ComboboxOption } from "@/components/shared/combobox";
import { useShell } from "@/components/shell/ShellContext";
import { moveBetweenEnvelopes } from "@/lib/actions/envelopes";

export type AccountOption = ComboboxOption & { currency: string };

type FormState = {
  fromEnvelopeId: string;
  toEnvelopeId: string;
  accountId: string;
  amountText: string;
};

function Fields({
  initial,
  formRef,
  envelopes,
  accounts,
}: {
  initial: FormState;
  formRef: MutableRefObject<FormState>;
  envelopes: ComboboxOption[];
  accounts: AccountOption[];
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        From envelope
        <Combobox
          options={envelopes}
          value={initial.fromEnvelopeId}
          onChange={(id) => {
            formRef.current.fromEnvelopeId = id;
          }}
        />
      </label>
      <label style={labelStyle}>
        To envelope
        <Combobox
          options={envelopes}
          value={initial.toEnvelopeId}
          onChange={(id) => {
            formRef.current.toEnvelopeId = id;
          }}
        />
      </label>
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

// EN-2: moves money between any two envelopes within the same account, keeping that account's
// total unchanged - the Money screen's "move between envelopes" action spec.md's UI table calls
// for, which (like initial fund-envelope seeding) had no UI wired to it until now.
export function MoveMoneySheet({
  envelopes,
  accounts,
  currencyDecimals,
}: {
  envelopes: ComboboxOption[];
  accounts: AccountOption[];
  currencyDecimals: Record<string, number>;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<FormState>({
    fromEnvelopeId: envelopes[0]?.id ?? "",
    toEnvelopeId: envelopes[1]?.id ?? envelopes[0]?.id ?? "",
    accountId: accounts[0]?.id ?? "",
    amountText: "",
  });

  // Same staleness risk T086 found elsewhere: useRef's initializer runs once at mount, so
  // re-validate every default against current props on each open.
  function syncDefaults() {
    const f = formRef.current;
    formRef.current = {
      ...f,
      fromEnvelopeId: envelopes.some((e) => e.id === f.fromEnvelopeId)
        ? f.fromEnvelopeId
        : (envelopes[0]?.id ?? ""),
      toEnvelopeId: envelopes.some((e) => e.id === f.toEnvelopeId)
        ? f.toEnvelopeId
        : (envelopes[1]?.id ?? envelopes[0]?.id ?? ""),
      accountId: accounts.some((a) => a.id === f.accountId)
        ? f.accountId
        : (accounts[0]?.id ?? ""),
    };
  }

  function openForm(error?: string) {
    syncDefaults();
    openSheet({
      title: "Move money",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Fields
          initial={formRef.current}
          formRef={formRef}
          envelopes={envelopes}
          accounts={accounts}
        />
      ),
    });
  }

  async function handleSave() {
    const { fromEnvelopeId, toEnvelopeId, accountId, amountText } =
      formRef.current;
    const amountMajor = Number(amountText);
    if (
      !fromEnvelopeId ||
      !toEnvelopeId ||
      !accountId ||
      !Number.isFinite(amountMajor) ||
      amountMajor <= 0
    ) {
      openForm("Enter two envelopes, an account and a positive amount.");
      return;
    }
    const account = accounts.find((a) => a.id === accountId);
    const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const result = await moveBetweenEnvelopes({
      fromEnvelopeId,
      toEnvelopeId,
      accountId,
      amountMinor,
    });
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast("Money moved.");
  }

  const disabled = envelopes.length < 2 || accounts.length === 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => openForm()}
      style={{ ...secondaryButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      Move money
    </button>
  );
}
