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
import { createCategory } from "@/lib/actions/categories";
import { logSpend } from "@/lib/actions/transactions";

export type AccountOption = ComboboxOption & { currency: string };
export type CategoryOption = { id: string; name: string };

const NO_CATEGORY = { id: "", name: "No category" };

type FormState = {
  envelopeId: string;
  accountId: string;
  amountText: string;
  descriptionText: string;
  categoryId: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function Fields({
  initial,
  formRef,
  envelopes,
  accounts,
  categories,
  onCreateCategory,
}: {
  initial: FormState;
  formRef: MutableRefObject<FormState>;
  envelopes: ComboboxOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  onCreateCategory: (name: string) => void;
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
    </div>
  );
}

// EN-1, per a staging test-plan note: recording an expense against a fund envelope required a
// detour through Spend, same gap T100 fixed for adding money - this is that sibling action,
// reusing the already envelope-kind-agnostic logSpend.
export function AddExpenseSheet({
  envelopes,
  accounts,
  categories,
  currencyDecimals,
}: {
  envelopes: ComboboxOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  currencyDecimals: Record<string, number>;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  // A ref, not state: a newly created category must be visible to the very next openForm()
  // call inside the same handler that creates it, matching add-transaction-sheet.tsx's pattern.
  const categoriesRef = useRef<CategoryOption[]>(categories);
  const formRef = useRef<FormState>({
    envelopeId: envelopes[0]?.id ?? "",
    accountId: accounts[0]?.id ?? "",
    amountText: "",
    descriptionText: "",
    categoryId: "",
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
      title: "Add expense",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Fields
          initial={formRef.current}
          formRef={formRef}
          envelopes={envelopes}
          accounts={accounts}
          categories={categoriesRef.current}
          onCreateCategory={(name) => void handleCreateCategory(name)}
        />
      ),
    });
  }

  async function handleCreateCategory(name: string) {
    const result = await createCategory({ name });
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    if (!categoriesRef.current.some((c) => c.id === result.category.id)) {
      categoriesRef.current = [...categoriesRef.current, result.category];
    }
    formRef.current.categoryId = result.category.id;
    openForm();
  }

  async function handleSave() {
    const { envelopeId, accountId, amountText, descriptionText, categoryId } =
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

    const result = await logSpend({
      envelopeId,
      accountId,
      amountMinor,
      occurredAt: today(),
      description: descriptionText.trim() || undefined,
      categoryId: categoryId || undefined,
    });
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast("Spending logged.");
  }

  const disabled = envelopes.length === 0 || accounts.length === 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => openForm()}
      style={{ ...secondaryButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      Add expense
    </button>
  );
}
