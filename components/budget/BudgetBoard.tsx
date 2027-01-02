"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type MutableRefObject } from "react";
import {
  cardStyle,
  inputStyle,
  labelStyle,
  primaryButtonStyle,
  secondaryButtonStyle,
} from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import {
  ReleaseFutureSpendableSheet,
  type FutureSpendableBalance,
} from "@/components/budget/release-future-spendable-sheet";
import { SECTION_COLORS } from "@/lib/budget-colors";
import {
  changePayrollDate,
  deleteBudgetItem,
  deleteIncomeLine,
  moveToActual,
  reorderSections,
  tickTransfer,
  undoMoveToActual,
  upsertBudgetItem,
  upsertBudgetSection,
  upsertIncomeLine,
  type UpsertBudgetItemInput,
  type UpsertBudgetSectionInput,
  type UpsertIncomeLineInput,
} from "@/lib/actions/budget";
import {
  createEnvelope,
  type CreateEnvelopeInput,
} from "@/lib/actions/envelopes";
import { formatMoney, type CurrencyMeta } from "@/lib/engine/money";
import {
  leftover,
  planMoveToActual,
  type BudgetItem,
  type IncomeLine,
} from "@/lib/engine/payroll";
import { isWithinUndoWindow } from "@/lib/engine/undo";

export type PayrollOption = { id: string; payDate: string; moved: boolean };
export type BudgetItemRow = {
  id: string;
  name: string;
  amountMinor: number;
  targetKind: "envelope" | "card_bill" | "spendable" | "future_spendable";
  targetEnvelopeId: string | null;
  accountId: string;
};
export type FutureSpendableEnvelopeRow = {
  id: string;
  name: string;
  totalMinor: number;
  balances: FutureSpendableBalance[];
};
export type BudgetSectionRow = {
  id: string;
  name: string;
  color: string;
  items: BudgetItemRow[];
};
export type IncomeLineRow = {
  id: string;
  name: string;
  amountMinor: number;
  accountId: string;
};
export type TransferRow = {
  id: string;
  fromAccountName: string;
  toAccountName: string;
  amountMinor: number;
  done: boolean;
};
type Account = { id: string; name: string };
type Envelope = { id: string; name: string; kind: string };

const COLOR_SWATCH: Record<string, string> = {
  Green: "#A8DAC8",
  Indigo: "#C9B3E3",
  Rust: "#F5B7A0",
  Teal: "#A8CDE8",
  Plum: "#CD9EC6",
  Gold: "#F0D895",
  Forest: "#AFD1B1",
  Berry: "#DC9AB9",
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(`${iso}T00:00:00Z`));
}

export function BudgetBoard({
  payrolls,
  selectedPayrollId,
  moved,
  movedAt,
  defaultLeftoverEnvelopeId,
  sections,
  income,
  leftoverMinor,
  currency,
  accounts,
  envelopes,
  futureSpendableEnvelopes,
  transfers,
}: {
  payrolls: PayrollOption[];
  selectedPayrollId: string;
  moved: boolean;
  movedAt: string | null;
  defaultLeftoverEnvelopeId: string | null;
  sections: BudgetSectionRow[];
  income: IncomeLineRow[];
  leftoverMinor: number;
  currency: CurrencyMeta;
  accounts: Account[];
  envelopes: Envelope[];
  futureSpendableEnvelopes: FutureSpendableEnvelopeRow[];
  transfers: TransferRow[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();

  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: currency.code }, currency);

  function openChangeDate(error?: string) {
    const ref: MutableRefObject<{ newDate: string }> = {
      current: {
        newDate:
          payrolls.find((p) => p.id === selectedPayrollId)?.payDate ?? "",
      },
    };
    openSheet({
      title: "Change payday",
      error,
      saveLabel: "Save",
      onSave: async () => {
        const result = await changePayrollDate({
          payrollId: selectedPayrollId,
          newDate: ref.current.newDate,
        });
        if (!result.ok) {
          openChangeDate(result.reason);
          return;
        }
        closeSheet();
        showToast("Payday changed.");
        router.refresh();
      },
      children: (
        <label style={labelStyle}>
          Payday
          <input
            style={inputStyle}
            type="date"
            defaultValue={ref.current.newDate}
            onChange={(e) => {
              ref.current.newDate = e.target.value;
            }}
          />
        </label>
      ),
    });
  }

  function openIncomeForm(initial: IncomeLineRow | null, error?: string) {
    const ref: MutableRefObject<UpsertIncomeLineInput> = {
      current: {
        incomeId: initial?.id,
        payrollId: selectedPayrollId,
        name: initial?.name ?? "",
        amountMinor: initial?.amountMinor ?? 0,
        accountId: initial?.accountId ?? accounts[0]?.id ?? "",
      },
    };

    async function save() {
      const result = await upsertIncomeLine(ref.current);
      if (!result.ok) {
        openIncomeForm(initial, result.reason);
        return;
      }
      closeSheet();
      showToast("Income saved.");
      router.refresh();
    }

    async function remove() {
      if (!initial) return;
      const result = await deleteIncomeLine({
        incomeId: initial.id,
        payrollId: selectedPayrollId,
      });
      if (!result.ok) {
        openIncomeForm(initial, result.reason);
        return;
      }
      closeSheet();
      showToast("Income removed.");
      router.refresh();
    }

    openSheet({
      title: initial ? "Edit income" : "Add income",
      error,
      saveLabel: "Save",
      onSave: () => void save(),
      onDelete: initial ? () => void remove() : undefined,
      deleteLabel: "Delete income",
      children: (
        <IncomeFields initial={ref.current} accounts={accounts} formRef={ref} />
      ),
    });
  }

  function openSectionForm(initial: BudgetSectionRow | null, error?: string) {
    const ref: MutableRefObject<UpsertBudgetSectionInput> = {
      current: {
        sectionId: initial?.id,
        payrollId: selectedPayrollId,
        name: initial?.name ?? "",
        color:
          (initial?.color as UpsertBudgetSectionInput["color"]) ??
          SECTION_COLORS[0],
      },
    };

    async function save() {
      const result = await upsertBudgetSection(ref.current);
      if (!result.ok) {
        openSectionForm(initial, result.reason);
        return;
      }
      closeSheet();
      showToast("Section saved.");
      router.refresh();
    }

    openSheet({
      title: initial ? "Edit section" : "Add section",
      error,
      saveLabel: "Save",
      onSave: () => void save(),
      children: <SectionFields initial={ref.current} formRef={ref} />,
    });
  }

  // FS-1: a Future Spendable envelope names its release target (a spendable envelope) and
  // offset up front, same as the DB requires - there's nothing else to pick here since the
  // group/account pickers other envelope kinds need don't apply to one funded by budget items.
  function openFutureSpendableEnvelopeForm(error?: string) {
    const spendableEnvelopes = envelopes.filter((e) => e.kind === "spendable");
    const ref: MutableRefObject<CreateEnvelopeInput> = {
      current: {
        groupId: null,
        name: "",
        kind: "future_spendable",
        startsOn: null,
        releaseTargetEnvelopeId: spendableEnvelopes[0]?.id,
        releaseOffsetDays: 15,
      },
    };

    async function save() {
      const result = await createEnvelope(ref.current);
      if (!result.ok) {
        openFutureSpendableEnvelopeForm(result.reason);
        return;
      }
      closeSheet();
      showToast("Envelope added.");
      router.refresh();
    }

    openSheet({
      title: "New Future Spendable envelope",
      error,
      saveLabel: "Save",
      onSave: () => void save(),
      children: (
        <FutureSpendableEnvelopeFields
          initial={ref.current}
          spendableEnvelopes={spendableEnvelopes}
          formRef={ref}
        />
      ),
    });
  }

  function openItemForm(
    sectionId: string,
    initial: BudgetItemRow | null,
    error?: string,
  ) {
    const ref: MutableRefObject<UpsertBudgetItemInput> = {
      current: {
        itemId: initial?.id,
        payrollId: selectedPayrollId,
        sectionId,
        name: initial?.name ?? "",
        amountMinor: initial?.amountMinor ?? 0,
        targetKind: initial?.targetKind ?? "envelope",
        targetEnvelopeId:
          initial?.targetKind === "card_bill"
            ? undefined
            : (initial?.targetEnvelopeId ?? envelopes[0]?.id),
        accountId: initial?.accountId ?? accounts[0]?.id ?? "",
      },
    };

    async function save() {
      const result = await upsertBudgetItem(ref.current);
      if (!result.ok) {
        openItemForm(sectionId, initial, result.reason);
        return;
      }
      closeSheet();
      showToast("Item saved.");
      router.refresh();
    }

    async function remove() {
      if (!initial) return;
      const result = await deleteBudgetItem({
        itemId: initial.id,
        payrollId: selectedPayrollId,
      });
      if (!result.ok) {
        openItemForm(sectionId, initial, result.reason);
        return;
      }
      closeSheet();
      showToast("Item removed.");
      router.refresh();
    }

    openSheet({
      title: initial ? "Edit item" : "Add item",
      error,
      saveLabel: "Save",
      onSave: () => void save(),
      onDelete: initial ? () => void remove() : undefined,
      deleteLabel: "Delete item",
      children: (
        <ItemFields
          initial={ref.current}
          accounts={accounts}
          envelopes={envelopes}
          formRef={ref}
        />
      ),
    });
  }

  async function move(sectionId: string, direction: -1 | 1) {
    const order = sections.map((s) => s.id);
    const index = order.indexOf(sectionId);
    const swapWith = index + direction;
    if (swapWith < 0 || swapWith >= order.length) return;
    [order[index], order[swapWith]] = [order[swapWith], order[index]];
    const result = await reorderSections({
      payrollId: selectedPayrollId,
      sectionIdsInOrder: order,
    });
    if (!result.ok) {
      showToast(result.reason);
      return;
    }
    router.refresh();
  }

  const envelopeNameById = new Map(envelopes.map((e) => [e.id, e.name]));
  const accountNameById = new Map(accounts.map((a) => [a.id, a.name]));

  function currentBudget(): { income: IncomeLine[]; items: BudgetItem[] } {
    return {
      income: income.map((i) => ({
        name: i.name,
        amount: { amountMinor: i.amountMinor, currency: currency.code },
        accountId: i.accountId,
      })),
      items: sections.flatMap((s) =>
        s.items.map((i) => ({
          id: i.id,
          amount: { amountMinor: i.amountMinor, currency: currency.code },
          targetKind: i.targetKind,
          targetEnvelopeId: i.targetEnvelopeId,
          accountId: i.accountId,
        })),
      ),
    };
  }

  function openMoveToActual(error?: string) {
    const ref: MutableRefObject<{
      leftoverEnvelopeId: string;
      leftoverAccountId: string;
    }> = {
      current: {
        leftoverEnvelopeId: defaultLeftoverEnvelopeId ?? envelopes[0]?.id ?? "",
        leftoverAccountId: accounts[0]?.id ?? "",
      },
    };

    async function confirm() {
      const result = await moveToActual({
        payrollId: selectedPayrollId,
        leftoverEnvelopeId: ref.current.leftoverEnvelopeId,
        leftoverAccountId: ref.current.leftoverAccountId,
      });
      if (!result.ok) {
        openMoveToActual(result.reason);
        return;
      }
      closeSheet();
      router.refresh();
      showToast("Moved to actual.", { onUndo: () => void handleUndo() });
    }

    function render() {
      const { income: incomeLines, items } = currentBudget();
      const plan = planMoveToActual(
        incomeLines,
        items,
        ref.current.leftoverEnvelopeId,
        ref.current.leftoverAccountId,
      );
      const leftoverAmount = leftover(
        incomeLines.map((i) => i.amount),
        items,
      );

      openSheet({
        title: "Move to actual",
        error:
          leftoverAmount.amountMinor < 0
            ? "Leftover is negative - reduce items or add income first."
            : error,
        saveLabel: "Confirm",
        onSave: () => void confirm(),
        children: (
          <div
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <label style={labelStyle}>
              Leftover envelope
              <select
                style={inputStyle}
                defaultValue={ref.current.leftoverEnvelopeId}
                onChange={(e) => {
                  ref.current.leftoverEnvelopeId = e.target.value;
                  render();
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
              Leftover account
              <select
                style={inputStyle}
                defaultValue={ref.current.leftoverAccountId}
                onChange={(e) => {
                  ref.current.leftoverAccountId = e.target.value;
                  render();
                }}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <div
              style={{ display: "flex", flexDirection: "column", gap: "4px" }}
            >
              <div style={{ fontWeight: 700 }}>Fills</div>
              {plan.envelopeFills.map((f, i) => (
                <div
                  key={i}
                  style={{ display: "flex", justifyContent: "space-between" }}
                >
                  <span>
                    {envelopeNameById.get(f.envelopeId) ?? f.envelopeId}
                  </span>
                  <span>{money(f.amount.amountMinor)}</span>
                </div>
              ))}
              {plan.transfers.length > 0 && (
                <>
                  <div style={{ fontWeight: 700, marginTop: "8px" }}>
                    Transfers needed
                  </div>
                  {plan.transfers.map((t, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                      }}
                    >
                      <span>
                        {accountNameById.get(t.fromAccountId) ??
                          t.fromAccountId}{" "}
                        → {accountNameById.get(t.toAccountId) ?? t.toAccountId}
                      </span>
                      <span>{money(t.amount.amountMinor)}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        ),
      });
    }

    render();
  }

  async function handleUndo() {
    const result = await undoMoveToActual({ payrollId: selectedPayrollId });
    showToast(result.ok ? "Move to actual undone." : result.reason, {
      durationMs: 2500,
    });
    router.refresh();
  }

  async function handleTick(transferId: string) {
    const result = await tickTransfer({ transferId });
    if (!result.ok) {
      showToast(result.reason);
      return;
    }
    router.refresh();
  }

  const withinUndoWindow = movedAt
    ? isWithinUndoWindow(new Date(movedAt), new Date())
    : false;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div
        style={{
          display: "flex",
          gap: "8px",
          overflowX: "auto",
          paddingBottom: "4px",
        }}
      >
        {payrolls.map((p) => (
          <Link
            key={p.id}
            href={`/budget?payroll=${p.id}`}
            style={{
              ...(p.id === selectedPayrollId
                ? primaryButtonStyle
                : secondaryButtonStyle),
              textDecoration: "none",
              whiteSpace: "nowrap",
            }}
          >
            {formatDate(p.payDate)}
            {p.moved ? " · Moved" : ""}
          </Link>
        ))}
      </div>

      {moved && (
        <div style={{ ...cardStyle, padding: "12px 16px", color: "#8A8F8B" }}>
          This payroll is locked - it has already been moved to actual.
          {withinUndoWindow && (
            <button
              type="button"
              style={{ ...secondaryButtonStyle, marginLeft: "10px" }}
              onClick={() => void handleUndo()}
            >
              Undo
            </button>
          )}
        </div>
      )}

      {moved && transfers.length > 0 && (
        <section
          style={{
            ...cardStyle,
            padding: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "16px" }}>Transfers</h2>
          {transfers.map((t) => (
            <div
              key={t.id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <span>
                {t.fromAccountName} → {t.toAccountName}: {money(t.amountMinor)}
              </span>
              <button
                type="button"
                style={t.done ? primaryButtonStyle : secondaryButtonStyle}
                onClick={() => void handleTick(t.id)}
              >
                {t.done ? "Done" : "Mark done"}
              </button>
            </div>
          ))}
        </section>
      )}

      <div
        style={{
          ...cardStyle,
          padding: "18px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div>
          <div style={{ fontSize: "13px", color: "#8A8F8B" }}>Leftover</div>
          <div style={{ fontSize: "22px", fontWeight: 700 }}>
            {money(leftoverMinor)}
          </div>
        </div>
        {!moved && (
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              style={secondaryButtonStyle}
              onClick={() => openChangeDate()}
            >
              Change payday
            </button>
            <button
              type="button"
              style={primaryButtonStyle}
              onClick={() => openMoveToActual()}
            >
              Move to actual
            </button>
          </div>
        )}
      </div>

      <section
        style={{
          ...cardStyle,
          padding: "18px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "16px" }}>Income</h2>
          {!moved && (
            <button
              type="button"
              style={secondaryButtonStyle}
              onClick={() => openIncomeForm(null)}
            >
              Add income
            </button>
          )}
        </div>
        {income.length === 0 && (
          <p style={{ color: "#8A8F8B", margin: 0 }}>No income lines yet.</p>
        )}
        {income.map((line) => (
          <button
            key={line.id}
            type="button"
            disabled={moved}
            onClick={() => openIncomeForm(line)}
            style={{
              textAlign: "left",
              display: "flex",
              justifyContent: "space-between",
              padding: "10px 12px",
              borderRadius: "14px",
              border: "1px solid #ECE7DC",
              background: "#FFFFFF",
              cursor: moved ? "default" : "pointer",
            }}
          >
            <span>{line.name}</span>
            <span style={{ fontWeight: 700 }}>{money(line.amountMinor)}</span>
          </button>
        ))}
      </section>

      <section
        style={{
          ...cardStyle,
          padding: "18px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "16px" }}>Future Spendable</h2>
          <button
            type="button"
            style={secondaryButtonStyle}
            onClick={() => openFutureSpendableEnvelopeForm()}
          >
            New envelope
          </button>
        </div>
        {futureSpendableEnvelopes.length === 0 && (
          <p style={{ color: "#8A8F8B", margin: 0 }}>
            No Future Spendable envelopes yet.
          </p>
        )}
        {futureSpendableEnvelopes.map((e) => (
          <div
            key={e.id}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "10px",
              padding: "10px 12px",
              borderRadius: "14px",
              border: "1px solid #ECE7DC",
              background: "#FFFFFF",
            }}
          >
            <span>{e.name}</span>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontWeight: 700 }}>{money(e.totalMinor)}</span>
              {e.balances.length > 0 && (
                <ReleaseFutureSpendableSheet
                  envelopeId={e.id}
                  balances={e.balances}
                  accounts={accounts}
                  currency={currency}
                />
              )}
            </div>
          </div>
        ))}
      </section>

      {sections.map((section, index) => (
        <section
          key={section.id}
          style={{
            ...cardStyle,
            padding: "18px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  background: COLOR_SWATCH[section.color] ?? "#999",
                }}
              />
              <h2 style={{ margin: 0, fontSize: "16px" }}>{section.name}</h2>
            </div>
            <div style={{ display: "flex", gap: "6px" }}>
              {!moved && (
                <>
                  <button
                    type="button"
                    aria-label="Move section up"
                    style={secondaryButtonStyle}
                    disabled={index === 0}
                    onClick={() => void move(section.id, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move section down"
                    style={secondaryButtonStyle}
                    disabled={index === sections.length - 1}
                    onClick={() => void move(section.id, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    style={secondaryButtonStyle}
                    onClick={() => openSectionForm(section)}
                  >
                    Edit
                  </button>
                </>
              )}
            </div>
          </div>
          {section.items.length === 0 && (
            <p style={{ color: "#8A8F8B", margin: 0 }}>No items yet.</p>
          )}
          {section.items.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={moved}
              onClick={() => openItemForm(section.id, item)}
              style={{
                textAlign: "left",
                display: "flex",
                justifyContent: "space-between",
                padding: "10px 12px",
                borderRadius: "14px",
                border: "1px solid #ECE7DC",
                background: "#FFFFFF",
                cursor: moved ? "default" : "pointer",
              }}
            >
              <span>{item.name}</span>
              <span style={{ fontWeight: 700 }}>{money(item.amountMinor)}</span>
            </button>
          ))}
          {!moved && (
            <button
              type="button"
              style={secondaryButtonStyle}
              onClick={() => openItemForm(section.id, null)}
            >
              Add item
            </button>
          )}
        </section>
      ))}

      {!moved && (
        <button
          type="button"
          style={primaryButtonStyle}
          onClick={() => openSectionForm(null)}
        >
          Add section
        </button>
      )}
    </div>
  );
}

function IncomeFields({
  initial,
  accounts,
  formRef,
}: {
  initial: UpsertIncomeLineInput;
  accounts: Account[];
  formRef: MutableRefObject<UpsertIncomeLineInput>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Name
        <input
          style={inputStyle}
          defaultValue={initial.name}
          onChange={(e) => {
            formRef.current.name = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Amount
        <input
          style={inputStyle}
          type="number"
          step="0.01"
          defaultValue={initial.amountMinor / 100}
          onChange={(e) => {
            formRef.current.amountMinor = Math.round(
              Number(e.target.value) * 100,
            );
          }}
        />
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
    </div>
  );
}

function SectionFields({
  initial,
  formRef,
}: {
  initial: UpsertBudgetSectionInput;
  formRef: MutableRefObject<UpsertBudgetSectionInput>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Name
        <input
          style={inputStyle}
          defaultValue={initial.name}
          onChange={(e) => {
            formRef.current.name = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Color
        <select
          style={inputStyle}
          defaultValue={initial.color}
          onChange={(e) => {
            formRef.current.color = e.target
              .value as UpsertBudgetSectionInput["color"];
          }}
        >
          {SECTION_COLORS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function ItemFields({
  initial,
  accounts,
  envelopes,
  formRef,
}: {
  initial: UpsertBudgetItemInput;
  accounts: Account[];
  envelopes: Envelope[];
  formRef: MutableRefObject<UpsertBudgetItemInput>;
}) {
  const [targetKind, setTargetKind] = useState(initial.targetKind);
  const showEnvelope = targetKind !== "card_bill";
  const envelopeOptions =
    targetKind === "future_spendable"
      ? envelopes.filter((e) => e.kind === "future_spendable")
      : envelopes;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Name
        <input
          style={inputStyle}
          defaultValue={initial.name}
          onChange={(e) => {
            formRef.current.name = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Amount
        <input
          style={inputStyle}
          type="number"
          step="0.01"
          defaultValue={initial.amountMinor / 100}
          onChange={(e) => {
            formRef.current.amountMinor = Math.round(
              Number(e.target.value) * 100,
            );
          }}
        />
      </label>
      <label style={labelStyle}>
        Type
        <select
          aria-label="Type"
          style={inputStyle}
          defaultValue={initial.targetKind}
          onChange={(e) => {
            const nextKind = e.target
              .value as UpsertBudgetItemInput["targetKind"];
            formRef.current.targetKind = nextKind;
            const nextOptions =
              nextKind === "future_spendable"
                ? envelopes.filter((opt) => opt.kind === "future_spendable")
                : envelopes;
            formRef.current.targetEnvelopeId =
              nextKind === "card_bill"
                ? undefined
                : (nextOptions[0]?.id ?? undefined);
            setTargetKind(nextKind);
          }}
        >
          <option value="envelope">Envelope</option>
          <option value="spendable">Spendable</option>
          <option value="future_spendable">Future Spendable</option>
          <option value="card_bill">Card bill</option>
        </select>
      </label>
      {showEnvelope && (
        <label style={labelStyle}>
          Envelope
          <select
            aria-label="Envelope"
            style={inputStyle}
            defaultValue={initial.targetEnvelopeId}
            onChange={(e) => {
              formRef.current.targetEnvelopeId = e.target.value;
            }}
          >
            {envelopeOptions.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </label>
      )}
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
    </div>
  );
}

function FutureSpendableEnvelopeFields({
  initial,
  spendableEnvelopes,
  formRef,
}: {
  initial: CreateEnvelopeInput;
  spendableEnvelopes: Envelope[];
  formRef: MutableRefObject<CreateEnvelopeInput>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Name
        <input
          style={inputStyle}
          defaultValue={initial.name}
          onChange={(e) => {
            formRef.current.name = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Releases into
        <select
          style={inputStyle}
          defaultValue={initial.releaseTargetEnvelopeId}
          onChange={(e) => {
            formRef.current.releaseTargetEnvelopeId = e.target.value;
          }}
        >
          {spendableEnvelopes.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
      </label>
      <label style={labelStyle}>
        Release offset (days after payday)
        <input
          style={inputStyle}
          type="number"
          defaultValue={initial.releaseOffsetDays ?? 15}
          onChange={(e) => {
            formRef.current.releaseOffsetDays = Number(e.target.value);
          }}
        />
      </label>
    </div>
  );
}
