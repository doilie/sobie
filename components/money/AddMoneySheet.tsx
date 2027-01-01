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
import { addMoney } from "@/lib/actions/transactions";

export type AccountOption = ComboboxOption & { currency: string };

type FormState = {
  envelopeId: string;
  accountId: string;
  amountText: string;
  descriptionText: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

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
        Envelope
        <Combobox
          options={envelopes}
          value={initial.envelopeId}
          onChange={(id) => {
            formRef.current.envelopeId = id;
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
      <label style={labelStyle}>
        Description
        <input
          style={inputStyle}
          type="text"
          maxLength={200}
          defaultValue={initial.descriptionText}
          onChange={(e) => {
            formRef.current.descriptionText = e.target.value;
          }}
        />
      </label>
    </div>
  );
}

// SP-6/EN-1: the Money screen is where fund envelopes live, so adding money to one shouldn't
// require a detour through Spend - this is the same addMoney action T098 already widened to
// accept any envelope kind, just reachable from the screen that actually shows fund envelopes.
export function AddMoneySheet({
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
    envelopeId: envelopes[0]?.id ?? "",
    accountId: accounts[0]?.id ?? "",
    amountText: "",
    descriptionText: "",
  });

  function syncDefaults() {
    const f = formRef.current;
    formRef.current = {
      ...f,
      envelopeId: envelopes.some((e) => e.id === f.envelopeId)
        ? f.envelopeId
        : (envelopes[0]?.id ?? ""),
      accountId: accounts.some((a) => a.id === f.accountId)
        ? f.accountId
        : (accounts[0]?.id ?? ""),
    };
  }

  function openForm(error?: string) {
    syncDefaults();
    openSheet({
      title: "Add money",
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
    const { envelopeId, accountId, amountText, descriptionText } =
      formRef.current;
    const amountMajor = Number(amountText);
    if (
      !envelopeId ||
      !accountId ||
      !Number.isFinite(amountMajor) ||
      amountMajor <= 0
    ) {
      openForm("Enter an envelope, account and a positive amount.");
      return;
    }
    const account = accounts.find((a) => a.id === accountId);
    const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const result = await addMoney({
      envelopeId,
      accountId,
      amountMinor,
      occurredAt: today(),
      description: descriptionText.trim() || undefined,
    });
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast("Money added.");
  }

  const disabled = envelopes.length === 0 || accounts.length === 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => openForm()}
      style={{ ...secondaryButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      Add money
    </button>
  );
}
