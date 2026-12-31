"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import { cardStyle, inputStyle, labelStyle } from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { updateSettings } from "@/lib/actions/settings";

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

export function GeneralSettings({
  thresholdFormatted,
  thresholdMajor,
  streakTarget,
  phpDecimals,
}: {
  thresholdFormatted: string;
  thresholdMajor: string;
  streakTarget: number;
  phpDecimals: number;
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<SettingsForm>({ thresholdMajor, streakTarget });

  function openEdit(error?: string) {
    openSheet({
      title: "Spend settings",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: <SettingsFields initial={formRef.current} formRef={formRef} />,
    });
  }

  async function handleSave() {
    const lowDailyThresholdMinor = Math.round(
      Number(formRef.current.thresholdMajor) * 10 ** phpDecimals,
    );
    const result = await updateSettings({
      lowDailyThresholdMinor,
      streakTarget: formRef.current.streakTarget,
    });
    if (!result.ok) {
      openEdit(result.reason);
      return;
    }
    closeSheet();
    showToast("Settings saved.");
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
      <h1
        style={{
          fontFamily: "'Fredoka', Inter, sans-serif",
          fontSize: "24px",
          margin: 0,
        }}
      >
        Settings
      </h1>
      <button
        type="button"
        onClick={() => {
          formRef.current = { thresholdMajor, streakTarget };
          openEdit();
        }}
        style={{
          ...cardStyle,
          textAlign: "left",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          padding: "16px",
          cursor: "pointer",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>Low daily threshold</span>
          <span style={{ fontWeight: 700 }}>{thresholdFormatted}</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>Streak target</span>
          <span style={{ fontWeight: 700 }}>{streakTarget} days</span>
        </div>
      </button>

      <Link
        href="/more/settings/currencies"
        style={{
          ...cardStyle,
          display: "block",
          padding: "16px",
          fontWeight: 700,
          color: "inherit",
          textDecoration: "none",
        }}
      >
        Currencies
      </Link>
    </div>
  );
}
