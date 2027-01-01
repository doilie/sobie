"use client";

import { useRouter } from "next/navigation";
import { type MutableRefObject } from "react";
import {
  inputStyle,
  labelStyle,
  primaryButtonStyle,
} from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { releaseFutureSpendable } from "@/lib/actions/future-spendable";
import { formatMoney, type CurrencyMeta } from "@/lib/engine/money";

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export type FutureSpendableBalance = {
  accountId: string;
  accountName: string;
  amountMinor: number;
};

type ReleaseLine = {
  accountId: string;
  amountMinor: number;
  toAccountId: string;
};
type ReleaseForm = { occurredOn: string; lines: ReleaseLine[] };

// FS-2: one line per account currently holding a balance here, each independently routable to
// its own target account, dated to whenever the owner actually moved the matching money between
// their own bank accounts - not necessarily today, and not necessarily the planned release date.
export function ReleaseFutureSpendableSheet({
  envelopeId,
  balances,
  accounts,
  currency,
}: {
  envelopeId: string;
  balances: FutureSpendableBalance[];
  accounts: { id: string; name: string }[];
  currency: CurrencyMeta;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: currency.code }, currency);

  function openRelease(error?: string) {
    const ref: MutableRefObject<ReleaseForm> = {
      current: {
        occurredOn: todayISO(),
        lines: balances.map((b) => ({
          accountId: b.accountId,
          amountMinor: b.amountMinor,
          toAccountId: b.accountId,
        })),
      },
    };

    async function confirm() {
      const result = await releaseFutureSpendable({
        envelopeId,
        occurredOn: ref.current.occurredOn,
        lines: ref.current.lines,
      });
      if (!result.ok) {
        openRelease(result.reason);
        return;
      }
      closeSheet();
      showToast("Released.");
      router.refresh();
    }

    openSheet({
      title: "Release",
      error,
      saveLabel: "Release",
      onSave: () => void confirm(),
      children: (
        <ReleaseFields
          initial={ref.current}
          balances={balances}
          accounts={accounts}
          money={money}
          formRef={ref}
        />
      ),
    });
  }

  return (
    <button
      type="button"
      style={primaryButtonStyle}
      onClick={() => openRelease()}
    >
      Release
    </button>
  );
}

function ReleaseFields({
  initial,
  balances,
  accounts,
  money,
  formRef,
}: {
  initial: ReleaseForm;
  balances: FutureSpendableBalance[];
  accounts: { id: string; name: string }[];
  money: (amountMinor: number) => string;
  formRef: MutableRefObject<ReleaseForm>;
}) {
  const accountNameById = new Map(
    balances.map((b) => [b.accountId, b.accountName]),
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Transfer date
        <input
          style={inputStyle}
          type="date"
          defaultValue={initial.occurredOn}
          onChange={(e) => {
            formRef.current.occurredOn = e.target.value;
          }}
        />
      </label>
      {initial.lines.map((line, index) => (
        <div
          key={line.accountId}
          data-testid={`release-line-${line.accountId}`}
          style={{ display: "flex", flexDirection: "column", gap: "6px" }}
        >
          <div style={{ fontWeight: 700 }}>
            {accountNameById.get(line.accountId) ?? line.accountId} (
            {money(
              balances.find((b) => b.accountId === line.accountId)
                ?.amountMinor ?? 0,
            )}{" "}
            available)
          </div>
          <label style={labelStyle}>
            Amount
            <input
              style={inputStyle}
              type="number"
              step="0.01"
              defaultValue={line.amountMinor / 100}
              onChange={(e) => {
                formRef.current.lines[index].amountMinor = Math.round(
                  Number(e.target.value) * 100,
                );
              }}
            />
          </label>
          <label style={labelStyle}>
            To account
            <select
              style={inputStyle}
              defaultValue={line.toAccountId}
              onChange={(e) => {
                formRef.current.lines[index].toAccountId = e.target.value;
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
      ))}
    </div>
  );
}
