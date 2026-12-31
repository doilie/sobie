"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { Combobox } from "@/components/shared/combobox";
import { useShell } from "@/components/shell/ShellContext";
import {
  allocateCharge,
  markStatementPaid,
  undoStatementPayment,
} from "@/lib/actions/cards";

export type EnvelopeOption = { id: string; name: string };
export type AccountOption = { id: string; name: string; currency: string };
export type BudgetItemOption = { id: string; label: string };

// One not-yet-allocated occurrence on a statement (CC-7) - enough to show and to allocate.
export type AllocatableOccurrence = {
  chargeId: string;
  occurrenceIndex: number;
  description: string;
  amountFormatted: string;
};

type PaySource = "skip" | "envelope" | "card_budget" | "outside";

const PAY_SOURCE_LABEL: Record<PaySource, string> = {
  skip: "Not yet",
  envelope: "Envelope",
  card_budget: "Card budget",
  outside: "Outside money",
};

type RowState = {
  paySource: PaySource;
  envelopeId: string;
  accountId: string;
  budgetItemId: string;
};

type FormState = Record<string, RowState>;

function rowKey(o: AllocatableOccurrence): string {
  return `${o.chargeId}:${o.occurrenceIndex}`;
}

function Rows({
  occurrences,
  initialRows,
  formRef,
  envelopes,
  accounts,
  budgetItems,
  onChange,
}: {
  occurrences: AllocatableOccurrence[];
  initialRows: FormState;
  formRef: MutableRefObject<FormState>;
  envelopes: EnvelopeOption[];
  accounts: AccountOption[];
  budgetItems: BudgetItemOption[];
  onChange: () => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {occurrences.map((o) => {
        const key = rowKey(o);
        const row = initialRows[key];
        return (
          <div
            key={key}
            style={{ display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              <span>{o.description}</span>
              <span>{o.amountFormatted}</span>
            </div>
            <div
              role="tablist"
              aria-label={`Pay with for ${o.description}`}
              style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}
            >
              {(Object.keys(PAY_SOURCE_LABEL) as PaySource[]).map((source) => (
                <button
                  key={source}
                  type="button"
                  role="tab"
                  aria-selected={row.paySource === source}
                  onClick={() => {
                    formRef.current[key] = { ...row, paySource: source };
                    onChange();
                  }}
                  style={
                    row.paySource === source
                      ? primaryButtonStyle
                      : secondaryButtonStyle
                  }
                >
                  {PAY_SOURCE_LABEL[source]}
                </button>
              ))}
            </div>
            {row.paySource === "envelope" && (
              <div style={{ display: "flex", gap: "8px" }}>
                <label style={{ ...labelStyle, flex: 1 }}>
                  Envelope
                  <Combobox
                    options={envelopes}
                    value={row.envelopeId}
                    onChange={(id) => {
                      formRef.current[key] = {
                        ...formRef.current[key],
                        envelopeId: id,
                      };
                    }}
                  />
                </label>
                <label style={{ ...labelStyle, flex: 1 }}>
                  Account
                  <Combobox
                    options={accounts}
                    value={row.accountId}
                    onChange={(id) => {
                      formRef.current[key] = {
                        ...formRef.current[key],
                        accountId: id,
                      };
                    }}
                  />
                </label>
              </div>
            )}
            {row.paySource === "card_budget" && (
              <label style={labelStyle}>
                Card budget
                <Combobox
                  options={budgetItems.map((b) => ({
                    id: b.id,
                    name: b.label,
                  }))}
                  value={row.budgetItemId}
                  onChange={(id) => {
                    formRef.current[key] = {
                      ...formRef.current[key],
                      budgetItemId: id,
                    };
                  }}
                />
              </label>
            )}
            {row.paySource === "outside" && (
              <label style={labelStyle}>
                Account
                <Combobox
                  options={accounts}
                  value={row.accountId}
                  onChange={(id) => {
                    formRef.current[key] = {
                      ...formRef.current[key],
                      accountId: id,
                    };
                  }}
                />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}

// CC-7..CC-9: the allocate/pay actions for one statement - allocating its not-yet-allocated
// charges to an envelope, card budget or outside money, and (once nothing is left unallocated
// or awaiting a payroll) marking it paid.
export function AllocateSheet({
  cardId,
  cutoffOn,
  unallocated,
  canMarkPaid,
  envelopes,
  accounts,
  budgetItems,
}: {
  cardId: string;
  cutoffOn: string;
  unallocated: AllocatableOccurrence[];
  canMarkPaid: boolean;
  envelopes: EnvelopeOption[];
  accounts: AccountOption[];
  budgetItems: BudgetItemOption[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<FormState>(
    Object.fromEntries(
      unallocated.map((o) => [
        rowKey(o),
        {
          paySource: "skip" as PaySource,
          envelopeId: envelopes[0]?.id ?? "",
          accountId: accounts[0]?.id ?? "",
          budgetItemId: budgetItems[0]?.id ?? "",
        },
      ]),
    ),
  );

  function openForm(error?: string) {
    openSheet({
      title: "Allocate charges",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Rows
          occurrences={unallocated}
          initialRows={{ ...formRef.current }}
          formRef={formRef}
          envelopes={envelopes}
          accounts={accounts}
          budgetItems={budgetItems}
          onChange={() => openForm()}
        />
      ),
    });
  }

  async function handleSave() {
    const toAllocate = unallocated.filter(
      (o) => formRef.current[rowKey(o)].paySource !== "skip",
    );
    if (toAllocate.length === 0) {
      openForm("Pick where at least one charge is paid from.");
      return;
    }
    for (const o of toAllocate) {
      const row = formRef.current[rowKey(o)];
      if (row.paySource === "envelope" && (!row.envelopeId || !row.accountId)) {
        openForm("Pick an envelope and account.");
        return;
      }
      if (row.paySource === "card_budget" && !row.budgetItemId) {
        openForm("Pick a card budget.");
        return;
      }
      if (row.paySource === "outside" && !row.accountId) {
        openForm("Pick an account.");
        return;
      }
    }

    for (const o of toAllocate) {
      const row = formRef.current[rowKey(o)];
      const result = await allocateCharge({
        chargeId: o.chargeId,
        occurrenceIndex: o.occurrenceIndex,
        paySource: row.paySource as "envelope" | "card_budget" | "outside",
        sourceEnvelopeId:
          row.paySource === "envelope" ? row.envelopeId : undefined,
        sourceAccountId:
          row.paySource === "envelope" || row.paySource === "outside"
            ? row.accountId
            : undefined,
        budgetItemId:
          row.paySource === "card_budget" ? row.budgetItemId : undefined,
      });
      if (!result.ok) {
        openForm(result.reason);
        return;
      }
    }

    closeSheet();
    router.refresh();
    showToast(
      toAllocate.length === 1 ? "Charge allocated." : "Charges allocated.",
    );
  }

  async function handleMarkPaid() {
    const result = await markStatementPaid({ cardId, cutoffOn });
    if (!result.ok) {
      showToast(result.reason);
      return;
    }
    router.refresh();
    showToast("Statement marked as paid.", {
      onUndo: () => {
        void undoStatementPayment({ cardId, cutoffOn }).then(() =>
          router.refresh(),
        );
      },
    });
  }

  if (unallocated.length === 0 && !canMarkPaid) return null;

  return (
    <div style={{ display: "flex", gap: "8px" }}>
      {unallocated.length > 0 && (
        <button
          type="button"
          onClick={() => openForm()}
          style={secondaryButtonStyle}
        >
          Allocate
        </button>
      )}
      {canMarkPaid && (
        <button
          type="button"
          onClick={() => void handleMarkPaid()}
          style={primaryButtonStyle}
        >
          Mark as paid
        </button>
      )}
    </div>
  );
}
