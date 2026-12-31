"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  inputStyle,
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { Combobox } from "@/components/shared/combobox";
import { useShell } from "@/components/shell/ShellContext";
import { createCategory } from "@/lib/actions/categories";
import {
  addMoney,
  logSpend,
  undoTransaction,
} from "@/lib/actions/transactions";

const NO_CATEGORY = { id: "", name: "No category" };

export type SpendableEnvelopeOption = { id: string; name: string };
export type AccountOption = { id: string; name: string; currency: string };
export type CategoryOption = { id: string; name: string };

type Mode = "spend" | "add_money";

type FormState = {
  mode: Mode;
  envelopeId: string;
  accountId: string;
  amountText: string;
  occurredAt: string;
  categoryId: string;
  description: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function Fields({
  initial,
  formRef,
  envelopes,
  allEnvelopes,
  accounts,
  categories,
  onModeChange,
  onCreateCategory,
}: {
  initial: FormState;
  formRef: MutableRefObject<FormState>;
  envelopes: SpendableEnvelopeOption[];
  allEnvelopes: SpendableEnvelopeOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  onModeChange: (mode: Mode) => void;
  onCreateCategory: (name: string) => void;
}) {
  // SP-6/EN-1: adding money can seed any envelope, fund included, not only a spendable one -
  // otherwise a fund envelope like Emergency could never receive its first balance. Logging
  // spending (SP-5) stays spendable-only, matching the Spend screen's own purpose.
  const envelopeOptions = initial.mode === "spend" ? envelopes : allEnvelopes;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div
        role="tablist"
        aria-label="Transaction type"
        style={{ display: "flex", gap: "8px" }}
      >
        {(["spend", "add_money"] as const).map((mode) => (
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
            {mode === "spend" ? "Spend" : "Add money"}
          </button>
        ))}
      </div>
      <label style={labelStyle}>
        Envelope
        <Combobox
          options={envelopeOptions}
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
        Date
        <input
          style={inputStyle}
          type="date"
          max={today()}
          defaultValue={initial.occurredAt}
          onChange={(e) => {
            formRef.current.occurredAt = e.target.value;
          }}
        />
      </label>
      {initial.mode === "spend" && (
        <label style={labelStyle}>
          Category
          <Combobox
            options={[NO_CATEGORY, ...categories]}
            value={initial.categoryId}
            onChange={(id) => {
              formRef.current.categoryId = id;
            }}
            onCreate={onCreateCategory}
            createLabel={(text) => `Create "${text}"`}
          />
        </label>
      )}
      <label style={labelStyle}>
        Description (optional)
        <input
          style={inputStyle}
          type="text"
          maxLength={200}
          defaultValue={initial.description}
          onChange={(e) => {
            formRef.current.description = e.target.value;
          }}
        />
      </label>
    </div>
  );
}

export function AddTransactionSheet({
  envelopes,
  allEnvelopes,
  accounts,
  categories,
  currencyDecimals,
}: {
  envelopes: SpendableEnvelopeOption[];
  allEnvelopes: SpendableEnvelopeOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  currencyDecimals: Record<string, number>;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  // A ref, not state: a newly created category must be visible to the very next openForm()
  // call inside the same handler that creates it, which a state setter can't guarantee given
  // React's batching - openForm() always reads the current list from here.
  const categoriesRef = useRef<CategoryOption[]>(categories);
  const formRef = useRef<FormState>({
    mode: "spend",
    envelopeId: envelopes[0]?.id ?? "",
    accountId: accounts[0]?.id ?? "",
    amountText: "",
    occurredAt: today(),
    categoryId: "",
    description: "",
  });

  // Same staleness risk as add-charge-sheet.tsx's syncDefaults: useRef's initializer runs
  // once at mount, so re-validate envelope/account defaults against current props on every
  // open rather than trusting a value baked in before this household had any. Checked against
  // whichever list the current mode uses, since "add money" accepts any envelope (fund
  // included) while "spend" stays spendable-only.
  function syncDefaults() {
    const f = formRef.current;
    const envelopeOptions = f.mode === "spend" ? envelopes : allEnvelopes;
    formRef.current = {
      ...f,
      envelopeId: envelopeOptions.some((e) => e.id === f.envelopeId)
        ? f.envelopeId
        : (envelopeOptions[0]?.id ?? ""),
      accountId: accounts.some((a) => a.id === f.accountId)
        ? f.accountId
        : (accounts[0]?.id ?? ""),
    };
  }

  function openForm(mode: Mode, error?: string) {
    formRef.current = { ...formRef.current, mode };
    syncDefaults();
    openSheet({
      title: mode === "spend" ? "Log spending" : "Add money",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Fields
          initial={formRef.current}
          formRef={formRef}
          envelopes={envelopes}
          allEnvelopes={allEnvelopes}
          accounts={accounts}
          categories={categoriesRef.current}
          onModeChange={(next) => openForm(next)}
          onCreateCategory={(name) => void handleCreateCategory(name)}
        />
      ),
    });
  }

  async function handleCreateCategory(name: string) {
    const result = await createCategory({ name });
    if (!result.ok) {
      openForm(formRef.current.mode, result.reason);
      return;
    }
    if (!categoriesRef.current.some((c) => c.id === result.category.id)) {
      categoriesRef.current = [...categoriesRef.current, result.category];
    }
    formRef.current.categoryId = result.category.id;
    openForm(formRef.current.mode);
  }

  async function handleSave() {
    const {
      mode,
      envelopeId,
      accountId,
      amountText,
      occurredAt,
      categoryId,
      description,
    } = formRef.current;
    const amountMajor = Number(amountText);
    if (
      !envelopeId ||
      !accountId ||
      !Number.isFinite(amountMajor) ||
      amountMajor <= 0
    ) {
      openForm(mode, "Enter an envelope, account and a positive amount.");
      return;
    }
    const account = accounts.find((a) => a.id === accountId);
    const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const result =
      mode === "spend"
        ? await logSpend({
            envelopeId,
            accountId,
            amountMinor,
            occurredAt,
            categoryId: categoryId || undefined,
            description: description || undefined,
          })
        : await addMoney({
            envelopeId,
            accountId,
            amountMinor,
            occurredAt,
            description: description || undefined,
          });

    if (!result.ok) {
      openForm(mode, result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    const transactionId = result.transactionId;
    showToast(mode === "spend" ? "Spending logged." : "Money added.", {
      onUndo: () => void handleUndo(transactionId),
    });
  }

  async function handleUndo(transactionId: string) {
    const result = await undoTransaction({ transactionId });
    showToast(result.ok ? "Undone." : result.reason, { durationMs: 2500 });
    router.refresh();
  }

  const disabled = allEnvelopes.length === 0 || accounts.length === 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => openForm("spend")}
      style={{ ...primaryButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      Add transaction
    </button>
  );
}
