"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import { cardStyle, inputStyle, labelStyle } from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { updateProfile } from "@/lib/actions/account";
import { DeleteAccountSheet } from "./delete-account-sheet";
import { ImportSheet } from "./import-sheet";

type ProfileForm = { displayName: string; timeZone: string };

function ProfileFields({
  initial,
  formRef,
  timeZones,
}: {
  initial: ProfileForm;
  formRef: MutableRefObject<ProfileForm>;
  timeZones: string[];
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <label style={labelStyle}>
        Display name
        <input
          style={inputStyle}
          type="text"
          maxLength={100}
          defaultValue={initial.displayName}
          onChange={(e) => {
            formRef.current.displayName = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Time zone
        <select
          style={inputStyle}
          defaultValue={initial.timeZone}
          onChange={(e) => {
            formRef.current.timeZone = e.target.value;
          }}
        >
          {timeZones.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function AccountSettings({
  email,
  displayName,
  timeZone,
  timeZones,
}: {
  email: string;
  displayName: string;
  timeZone: string;
  timeZones: string[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<ProfileForm>({ displayName, timeZone });

  function openEdit(error?: string) {
    openSheet({
      title: "Edit profile",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <ProfileFields
          initial={formRef.current}
          formRef={formRef}
          timeZones={timeZones}
        />
      ),
    });
  }

  async function handleSave() {
    const result = await updateProfile({
      displayName: formRef.current.displayName,
      timeZone: formRef.current.timeZone,
    });
    if (!result.ok) {
      openEdit(result.reason);
      return;
    }
    closeSheet();
    showToast("Profile saved.");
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
        Account
      </h1>
      <button
        type="button"
        onClick={() => {
          formRef.current = { displayName, timeZone };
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
          <span>Display name</span>
          <span style={{ fontWeight: 700 }}>{displayName}</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>Time zone</span>
          <span style={{ fontWeight: 700 }}>{timeZone}</span>
        </div>
      </button>
      <div
        style={{
          ...cardStyle,
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          padding: "16px",
        }}
      >
        <span style={{ fontSize: "13px", color: "#5B6661" }}>Email</span>
        <span style={{ fontWeight: 700 }}>{email}</span>
      </div>
      <a
        href="/api/export"
        style={{
          ...cardStyle,
          display: "block",
          padding: "16px",
          fontWeight: 600,
          color: "inherit",
          textDecoration: "none",
        }}
      >
        Export my data
      </a>
      <ImportSheet />
      <DeleteAccountSheet />
    </div>
  );
}
