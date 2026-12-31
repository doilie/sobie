"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject, type ReactNode } from "react";
import { useShell } from "@/components/shell/ShellContext";
import { AccountFields } from "@/components/money/AccountsView";
import {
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
import {
  createEnvelope,
  createEnvelopeGroup,
  type CreateEnvelopeInput,
} from "@/lib/actions/envelopes";
import {
  deleteCurrency,
  upsertCurrency,
  type UpsertCurrencyInput,
} from "@/lib/actions/currencies";
import { updateSettings } from "@/lib/actions/settings";

type Currency = {
  code: string;
  symbol: string;
  rate_to_base_micro: number;
  decimals: number;
};
type Bank = { id: string; name: string };
type Account = { id: string; name: string; bank_id: string };
type Group = { id: string; name: string };
type Envelope = {
  id: string;
  name: string;
  kind: string;
  group_id: string | null;
};
type EnvelopeKind = "fund" | "spendable";

function Section({
  title,
  actions,
  children,
}: {
  title: string;
  actions: ReactNode;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <h2 style={{ fontSize: "17px", fontWeight: 700, margin: 0 }}>
          {title}
        </h2>
        <div style={{ display: "flex", gap: "8px" }}>{actions}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {children}
      </div>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div style={{ ...cardStyle, padding: "12px 16px" }}>{children}</div>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p style={{ color: "#5B6661", margin: 0 }}>{children}</p>;
}

function EnvelopeFields({
  kind,
  initial,
  groups,
  formRef,
}: {
  kind: EnvelopeKind;
  initial: CreateEnvelopeInput;
  groups: Group[];
  formRef: MutableRefObject<CreateEnvelopeInput>;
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
      {kind === "fund" && (
        <label style={labelStyle}>
          Group
          <select
            style={inputStyle}
            defaultValue={initial.groupId ?? ""}
            onChange={(e) => {
              formRef.current.groupId = e.target.value;
            }}
          >
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label style={labelStyle}>
        Starts on (optional)
        <input
          style={inputStyle}
          type="date"
          defaultValue={initial.startsOn ?? ""}
          onChange={(e) => {
            formRef.current.startsOn = e.target.value;
          }}
        />
      </label>
    </div>
  );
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
          autoFocus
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

function toCurrencyFormInput(c: Currency): UpsertCurrencyInput {
  return {
    code: c.code,
    symbol: c.symbol,
    rate: c.rate_to_base_micro / 1_000_000,
    decimals: c.decimals,
  };
}

type SettingsForm = { thresholdMajor: string; streakTarget: number };

function SettingsFields({
  initial,
  formRef,
}: {
  initial: SettingsForm;
  formRef: MutableRefObject<SettingsForm>;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Low daily threshold (₱)
        <input
          style={inputStyle}
          type="number"
          step="0.01"
          min="0"
          defaultValue={initial.thresholdMajor}
          onChange={(e) => {
            formRef.current.thresholdMajor = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Streak target (days)
        <input
          style={inputStyle}
          type="number"
          step="1"
          min="0"
          defaultValue={initial.streakTarget}
          onChange={(e) => {
            formRef.current.streakTarget = Number(e.target.value);
          }}
        />
      </label>
    </div>
  );
}

export function SetupGuide({
  banks,
  accounts,
  currencies,
  groups,
  envelopes,
  settings,
}: {
  banks: Bank[];
  accounts: Account[];
  currencies: Currency[];
  groups: Group[];
  envelopes: Envelope[];
  settings: {
    thresholdFormatted: string;
    thresholdMajor: string;
    streakTarget: number;
    phpDecimals: number;
  };
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const currencyCodes = currencies.map((c) => c.code);
  const bankById = new Map(banks.map((b) => [b.id, b.name]));
  const groupById = new Map(groups.map((g) => [g.id, g.name]));
  const fundEnvelopes = envelopes.filter((e) => e.kind === "fund");
  const spendableEnvelopes = envelopes.filter((e) => e.kind === "spendable");

  // --- Currencies ---
  const currencyFormRef = useRef<UpsertCurrencyInput>({
    code: "",
    symbol: "",
    rate: 1,
    decimals: 2,
  });
  function currencySheetFields(isNew: boolean, error?: string) {
    return {
      title: isNew ? "Add currency" : `Edit ${currencyFormRef.current.code}`,
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveCurrency(isNew),
      onDelete: isNew ? undefined : () => void handleDeleteCurrency(isNew),
      deleteLabel: "Delete currency",
      children: (
        <CurrencyFields
          initial={currencyFormRef.current}
          isNew={isNew}
          formRef={currencyFormRef}
        />
      ),
    };
  }
  function openCurrencySheet() {
    currencyFormRef.current = { code: "", symbol: "", rate: 1, decimals: 2 };
    openSheet(currencySheetFields(true));
  }
  function openEditCurrencySheet(currency: Currency) {
    currencyFormRef.current = toCurrencyFormInput(currency);
    openSheet(currencySheetFields(false));
  }
  async function handleSaveCurrency(isNew: boolean) {
    const result = await upsertCurrency(currencyFormRef.current);
    if (!result.ok) {
      openSheet(currencySheetFields(isNew, result.reason));
      return;
    }
    closeSheet();
    showToast(isNew ? "Currency added." : "Currency saved.");
    router.refresh();
  }
  async function handleDeleteCurrency(isNew: boolean) {
    const result = await deleteCurrency({
      currencyCode: currencyFormRef.current.code,
    });
    if (!result.ok) {
      openSheet(currencySheetFields(isNew, result.reason));
      return;
    }
    closeSheet();
    showToast("Currency deleted.");
    router.refresh();
  }

  // --- Preferences ---
  const settingsFormRef = useRef<SettingsForm>({
    thresholdMajor: settings.thresholdMajor,
    streakTarget: settings.streakTarget,
  });
  function settingsSheetFields(error?: string) {
    return {
      title: "Preferences",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveSettings(),
      children: (
        <SettingsFields
          initial={settingsFormRef.current}
          formRef={settingsFormRef}
        />
      ),
    };
  }
  function openSettingsSheet() {
    settingsFormRef.current = {
      thresholdMajor: settings.thresholdMajor,
      streakTarget: settings.streakTarget,
    };
    openSheet(settingsSheetFields());
  }
  async function handleSaveSettings() {
    const lowDailyThresholdMinor = Math.round(
      Number(settingsFormRef.current.thresholdMajor) *
        10 ** settings.phpDecimals,
    );
    const result = await updateSettings({
      lowDailyThresholdMinor,
      streakTarget: settingsFormRef.current.streakTarget,
    });
    if (!result.ok) {
      openSheet(settingsSheetFields(result.reason));
      return;
    }
    closeSheet();
    showToast("Preferences saved.");
    router.refresh();
  }

  // --- Banks ---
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

  // --- Accounts ---
  const accountFormRef = useRef<CreateAccountInput>({
    bankId: "",
    name: "",
    currency: "",
    liquidity: "liquid",
  });
  function accountSheetFields(error?: string) {
    return {
      title: "Add account",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveAccount(),
      children: (
        <AccountFields
          initial={accountFormRef.current}
          banks={banks}
          currencies={currencyCodes}
          formRef={accountFormRef}
        />
      ),
    };
  }
  function openAccountSheet() {
    if (currencyCodes.length === 0) {
      openSheet({
        title: "Add account",
        saveLabel: "Add a currency first",
        onSave: openCurrencySheet,
        children: <Empty>Add a currency before you can add an account.</Empty>,
      });
      return;
    }
    if (banks.length === 0) {
      openSheet({
        title: "Add account",
        saveLabel: "Add a bank first",
        onSave: openBankSheet,
        children: <Empty>Add a bank before you can add an account.</Empty>,
      });
      return;
    }
    accountFormRef.current = {
      bankId: banks[0].id,
      name: "",
      currency: currencyCodes[0] ?? "",
      liquidity: "liquid",
    };
    openSheet(accountSheetFields());
  }
  async function handleSaveAccount() {
    const result = await createAccount(accountFormRef.current);
    if (!result.ok) {
      openSheet(accountSheetFields(result.reason));
      return;
    }
    closeSheet();
    showToast("Account added.");
    router.refresh();
  }

  // --- Envelope groups ---
  const groupNameRef = useRef("");
  function groupSheetFields(error?: string) {
    return {
      title: "Add group",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveGroup(),
      children: (
        <label style={labelStyle}>
          Name
          <input
            style={inputStyle}
            autoFocus
            defaultValue={groupNameRef.current}
            onChange={(e) => {
              groupNameRef.current = e.target.value;
            }}
          />
        </label>
      ),
    };
  }
  function openGroupSheet() {
    groupNameRef.current = "";
    openSheet(groupSheetFields());
  }
  async function handleSaveGroup() {
    const result = await createEnvelopeGroup({ name: groupNameRef.current });
    if (!result.ok) {
      openSheet(groupSheetFields(result.reason));
      return;
    }
    closeSheet();
    showToast("Group added.");
    router.refresh();
  }

  // --- Envelopes (fund and spendable share the same action, different kind) ---
  const envelopeFormRef = useRef<CreateEnvelopeInput>({
    groupId: null,
    name: "",
    kind: "fund",
    startsOn: null,
  });
  function envelopeSheetFields(kind: EnvelopeKind, error?: string) {
    return {
      title: kind === "fund" ? "Add envelope" : "Add spendable envelope",
      error,
      saveLabel: "Save",
      onSave: () => void handleSaveEnvelope(kind),
      children: (
        <EnvelopeFields
          kind={kind}
          initial={envelopeFormRef.current}
          groups={groups}
          formRef={envelopeFormRef}
        />
      ),
    };
  }
  function openEnvelopeSheet(kind: EnvelopeKind) {
    if (kind === "fund" && groups.length === 0) {
      openSheet({
        title: "Add envelope",
        saveLabel: "Add a group first",
        onSave: openGroupSheet,
        children: <Empty>Add a group before you can add an envelope.</Empty>,
      });
      return;
    }
    envelopeFormRef.current = {
      groupId: kind === "fund" ? groups[0].id : null,
      name: "",
      kind,
      startsOn: null,
    };
    openSheet(envelopeSheetFields(kind));
  }
  async function handleSaveEnvelope(kind: EnvelopeKind) {
    const result = await createEnvelope(envelopeFormRef.current);
    if (!result.ok) {
      openSheet(envelopeSheetFields(kind, result.reason));
      return;
    }
    closeSheet();
    showToast(
      kind === "fund" ? "Envelope added." : "Spendable envelope added.",
    );
    router.refresh();
  }

  return (
    <div
      style={{
        padding: "24px",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
      }}
    >
      <h1
        style={{
          fontFamily: "'Fredoka', Inter, sans-serif",
          fontSize: "24px",
          margin: 0,
        }}
      >
        Setup
      </h1>

      <Section
        title="Currencies"
        actions={
          <button
            type="button"
            onClick={openCurrencySheet}
            style={primaryButtonStyle}
          >
            + Add currency
          </button>
        }
      >
        {currencies.length === 0 ? (
          <Empty>No currencies yet. Add one before adding an account.</Empty>
        ) : (
          currencies.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => openEditCurrencySheet(c)}
              style={{
                ...cardStyle,
                textAlign: "left",
                padding: "12px 16px",
                cursor: "pointer",
              }}
            >
              {c.symbol} {c.code}{" "}
              <span style={{ color: "#5B6661" }}>· {c.decimals} decimals</span>
            </button>
          ))
        )}
      </Section>

      <Section
        title="Banks"
        actions={
          <button
            type="button"
            onClick={openBankSheet}
            style={primaryButtonStyle}
          >
            + Add bank
          </button>
        }
      >
        {banks.length === 0 ? (
          <Empty>No banks yet.</Empty>
        ) : (
          banks.map((b) => <Row key={b.id}>{b.name}</Row>)
        )}
      </Section>

      <Section
        title="Accounts"
        actions={
          <button
            type="button"
            onClick={() => openAccountSheet()}
            style={primaryButtonStyle}
          >
            + Add account
          </button>
        }
      >
        {accounts.length === 0 ? (
          <Empty>No accounts yet.</Empty>
        ) : (
          accounts.map((a) => (
            <Row key={a.id}>
              {a.name}{" "}
              <span style={{ color: "#5B6661" }}>
                · {bankById.get(a.bank_id)}
              </span>
            </Row>
          ))
        )}
      </Section>

      <Section
        title="Envelopes"
        actions={
          <>
            <button
              type="button"
              onClick={openGroupSheet}
              style={secondaryButtonStyle}
            >
              + Add group
            </button>
            <button
              type="button"
              onClick={() => openEnvelopeSheet("fund")}
              style={primaryButtonStyle}
            >
              + Add envelope
            </button>
          </>
        }
      >
        {fundEnvelopes.length === 0 ? (
          <Empty>No envelopes yet.</Empty>
        ) : (
          fundEnvelopes.map((e) => (
            <Row key={e.id}>
              {e.name}{" "}
              <span style={{ color: "#5B6661" }}>
                · {e.group_id ? groupById.get(e.group_id) : "No group"}
              </span>
            </Row>
          ))
        )}
      </Section>

      <Section
        title="Spendable"
        actions={
          <button
            type="button"
            onClick={() => openEnvelopeSheet("spendable")}
            style={primaryButtonStyle}
          >
            + Add spendable envelope
          </button>
        }
      >
        {spendableEnvelopes.length === 0 ? (
          <Empty>No spendable envelopes yet.</Empty>
        ) : (
          spendableEnvelopes.map((e) => <Row key={e.id}>{e.name}</Row>)
        )}
      </Section>

      <Section
        title="Preferences"
        actions={
          <button
            type="button"
            onClick={openSettingsSheet}
            style={secondaryButtonStyle}
          >
            Edit
          </button>
        }
      >
        <Row>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>Low daily threshold</span>
            <span style={{ fontWeight: 700 }}>
              {settings.thresholdFormatted}
            </span>
          </div>
        </Row>
        <Row>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span>Streak target</span>
            <span style={{ fontWeight: 700 }}>
              {settings.streakTarget} days
            </span>
          </div>
        </Row>
      </Section>
    </div>
  );
}
