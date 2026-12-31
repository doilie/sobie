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
import { addCardCharge, type AddCardChargeInput } from "@/lib/actions/cards";
import { createCategory } from "@/lib/actions/categories";

const NO_CATEGORY = { id: "", name: "No category" };

export type CardOption = { id: string; name: string };
export type EnvelopeOption = { id: string; name: string };
export type AccountOption = { id: string; name: string; currency: string };
export type CategoryOption = { id: string; name: string };
// A payroll's card_bill budget item this household can pay a charge from (PB-6) - the page
// computes the label (e.g. "Miles+ · Dec 30 payroll") since that needs the payroll/card context
// this sheet doesn't otherwise have.
export type BudgetItemOption = { id: string; label: string };

type PaySource = "envelope" | "card_budget" | "outside" | "unallocated";
type RepeatMode = "once" | "installments" | "monthly";

const PAY_SOURCE_LABEL: Record<PaySource, string> = {
  envelope: "Envelope",
  card_budget: "Card budget",
  outside: "Outside money",
  unallocated: "Decide later",
};

type FormState = {
  cardId: string;
  amountText: string;
  chargedOn: string;
  description: string;
  categoryId: string;
  paySource: PaySource;
  envelopeId: string;
  accountId: string;
  budgetItemId: string;
  repeatMode: RepeatMode;
  monthsText: string;
};

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function Fields({
  initial,
  formRef,
  cards,
  envelopes,
  accounts,
  categories,
  budgetItems,
  onPaySourceChange,
  onRepeatModeChange,
  onCreateCategory,
}: {
  initial: FormState;
  formRef: MutableRefObject<FormState>;
  cards: CardOption[];
  envelopes: EnvelopeOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  budgetItems: BudgetItemOption[];
  onPaySourceChange: (paySource: PaySource) => void;
  onRepeatModeChange: (repeatMode: RepeatMode) => void;
  onCreateCategory: (name: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Card
        <select
          style={inputStyle}
          defaultValue={initial.cardId}
          onChange={(e) => {
            formRef.current.cardId = e.target.value;
          }}
        >
          {cards.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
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
          defaultValue={initial.chargedOn}
          onChange={(e) => {
            formRef.current.chargedOn = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Description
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
      <label style={labelStyle}>
        Category (optional)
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

      <div
        role="tablist"
        aria-label="Pay with"
        style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}
      >
        {(Object.keys(PAY_SOURCE_LABEL) as PaySource[]).map((source) => (
          <button
            key={source}
            type="button"
            role="tab"
            aria-selected={initial.paySource === source}
            onClick={() => onPaySourceChange(source)}
            style={
              initial.paySource === source
                ? primaryButtonStyle
                : secondaryButtonStyle
            }
          >
            {PAY_SOURCE_LABEL[source]}
          </button>
        ))}
      </div>

      {initial.paySource === "envelope" && (
        <>
          <label style={labelStyle}>
            Envelope
            <select
              style={inputStyle}
              defaultValue={initial.envelopeId}
              onChange={(e) => {
                formRef.current.envelopeId = e.target.value;
              }}
            >
              {envelopes.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label style={labelStyle}>
            Account
            <select
              style={inputStyle}
              defaultValue={initial.accountId}
              onChange={(e) => {
                formRef.current.accountId = e.target.value;
              }}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {initial.paySource === "card_budget" && (
        <label style={labelStyle}>
          Card budget
          <select
            style={inputStyle}
            defaultValue={initial.budgetItemId}
            onChange={(e) => {
              formRef.current.budgetItemId = e.target.value;
            }}
          >
            {budgetItems.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {initial.paySource === "outside" && (
        <label style={labelStyle}>
          Account
          <select
            style={inputStyle}
            defaultValue={initial.accountId}
            onChange={(e) => {
              formRef.current.accountId = e.target.value;
            }}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div
        role="tablist"
        aria-label="Repeat"
        style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}
      >
        {(
          [
            ["once", "One-time"],
            ["installments", "Installments"],
            ["monthly", "Repeats monthly"],
          ] as [RepeatMode, string][]
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={initial.repeatMode === mode}
            onClick={() => onRepeatModeChange(mode)}
            style={
              initial.repeatMode === mode
                ? primaryButtonStyle
                : secondaryButtonStyle
            }
          >
            {label}
          </button>
        ))}
      </div>
      {initial.repeatMode === "installments" && (
        <label style={labelStyle}>
          Number of months
          <input
            style={inputStyle}
            type="number"
            step="1"
            min="2"
            inputMode="numeric"
            defaultValue={initial.monthsText}
            onChange={(e) => {
              formRef.current.monthsText = e.target.value;
            }}
          />
        </label>
      )}
    </div>
  );
}

export function AddChargeSheet({
  cards,
  envelopes,
  accounts,
  categories,
  budgetItems,
  currencyDecimals,
}: {
  cards: CardOption[];
  envelopes: EnvelopeOption[];
  accounts: AccountOption[];
  categories: CategoryOption[];
  budgetItems: BudgetItemOption[];
  currencyDecimals: Record<string, number>;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  // A ref, not state: a newly created category must be visible to the very next openForm()
  // call inside the same handler that creates it, which a state setter can't guarantee given
  // React's batching - openForm() always reads the current list from here.
  const categoriesRef = useRef<CategoryOption[]>(categories);
  const formRef = useRef<FormState>({
    cardId: cards[0]?.id ?? "",
    amountText: "",
    chargedOn: today(),
    description: "",
    categoryId: "",
    paySource: "envelope",
    envelopeId: envelopes[0]?.id ?? "",
    accountId: accounts[0]?.id ?? "",
    budgetItemId: budgetItems[0]?.id ?? "",
    repeatMode: "once",
    monthsText: "2",
  });

  // The lists below can go from empty to populated without this component remounting
  // (e.g. creating the household's first card, then opening this sheet right after a
  // router.refresh()) - useRef's initializer only runs once, so re-validate against the
  // current props on every open rather than trusting a value baked in at mount time.
  function syncDefaults() {
    const f = formRef.current;
    formRef.current = {
      ...f,
      cardId: cards.some((c) => c.id === f.cardId)
        ? f.cardId
        : (cards[0]?.id ?? ""),
      envelopeId: envelopes.some((e) => e.id === f.envelopeId)
        ? f.envelopeId
        : (envelopes[0]?.id ?? ""),
      accountId: accounts.some((a) => a.id === f.accountId)
        ? f.accountId
        : (accounts[0]?.id ?? ""),
      budgetItemId: budgetItems.some((b) => b.id === f.budgetItemId)
        ? f.budgetItemId
        : (budgetItems[0]?.id ?? ""),
    };
  }

  function openForm(error?: string) {
    syncDefaults();
    openSheet({
      title: "Add card charge",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Fields
          initial={formRef.current}
          formRef={formRef}
          cards={cards}
          envelopes={envelopes}
          accounts={accounts}
          categories={categoriesRef.current}
          budgetItems={budgetItems}
          onPaySourceChange={(paySource) => {
            formRef.current = { ...formRef.current, paySource };
            openForm();
          }}
          onRepeatModeChange={(repeatMode) => {
            formRef.current = { ...formRef.current, repeatMode };
            openForm();
          }}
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
    const {
      cardId,
      amountText,
      chargedOn,
      description,
      categoryId,
      paySource,
      envelopeId,
      accountId,
      budgetItemId,
      repeatMode,
      monthsText,
    } = formRef.current;
    const amountMajor = Number(amountText);
    if (!cardId || !Number.isFinite(amountMajor) || amountMajor <= 0) {
      openForm("Enter a card and a positive amount.");
      return;
    }
    if (!description.trim()) {
      openForm("Add a description.");
      return;
    }
    if (paySource === "envelope" && (!envelopeId || !accountId)) {
      openForm("Pick an envelope and account.");
      return;
    }
    if (paySource === "card_budget" && !budgetItemId) {
      openForm("Pick a card budget.");
      return;
    }
    if (paySource === "outside" && !accountId) {
      openForm("Pick an account.");
      return;
    }
    const months = Number(monthsText);
    if (
      repeatMode === "installments" &&
      (!Number.isInteger(months) || months < 2)
    ) {
      openForm("Enter at least 2 months.");
      return;
    }

    const account = accounts.find((a) => a.id === accountId);
    const decimals = account ? (currencyDecimals[account.currency] ?? 2) : 2;
    const amountMinor = Math.round(amountMajor * 10 ** decimals);

    const input: AddCardChargeInput = {
      cardId,
      chargedOn,
      amountMinor,
      description: description.trim(),
      categoryId: categoryId || undefined,
      paySource,
      sourceEnvelopeId: paySource === "envelope" ? envelopeId : undefined,
      sourceAccountId:
        paySource === "envelope" || paySource === "outside"
          ? accountId
          : undefined,
      budgetItemId: paySource === "card_budget" ? budgetItemId : undefined,
      installments: repeatMode === "installments" ? months : undefined,
      repeatMonthly: repeatMode === "monthly",
    };

    const result = await addCardCharge(input);
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast("Charge added.");
  }

  const disabled = cards.length === 0;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => openForm()}
      style={{ ...primaryButtonStyle, opacity: disabled ? 0.5 : 1 }}
    >
      Add card charge
    </button>
  );
}
