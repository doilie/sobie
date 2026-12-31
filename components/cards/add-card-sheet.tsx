"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  inputStyle,
  labelStyle,
  primaryButtonStyle,
} from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { createCard, type CreateCardInput } from "@/lib/actions/cards";

export type BankOption = { id: string; name: string };

type FormState = {
  bankId: string;
  name: string;
  cutoffDayText: string;
  dueOffsetDaysText: string;
};

function Fields({
  initial,
  banks,
  formRef,
}: {
  initial: FormState;
  banks: BankOption[];
  formRef: MutableRefObject<FormState>;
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
      <label style={labelStyle}>
        Bank
        <select
          style={inputStyle}
          defaultValue={initial.bankId}
          onChange={(e) => {
            formRef.current.bankId = e.target.value;
          }}
        >
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </label>
      <label style={labelStyle}>
        Cut-off day
        <input
          style={inputStyle}
          type="number"
          step="1"
          min="1"
          max="31"
          inputMode="numeric"
          defaultValue={initial.cutoffDayText}
          onChange={(e) => {
            formRef.current.cutoffDayText = e.target.value;
          }}
        />
      </label>
      <label style={labelStyle}>
        Due days after cut-off
        <input
          style={inputStyle}
          type="number"
          step="1"
          min="0"
          inputMode="numeric"
          defaultValue={initial.dueOffsetDaysText}
          onChange={(e) => {
            formRef.current.dueOffsetDaysText = e.target.value;
          }}
        />
      </label>
    </div>
  );
}

export function AddCardSheet({ banks }: { banks: BankOption[] }) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<FormState>({
    bankId: banks[0]?.id ?? "",
    name: "",
    cutoffDayText: "1",
    dueOffsetDaysText: "0",
  });

  function openForm(error?: string) {
    openSheet({
      title: "Add card",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: (
        <Fields initial={formRef.current} banks={banks} formRef={formRef} />
      ),
    });
  }

  function openNoBankPrompt() {
    openSheet({
      title: "Add card",
      saveLabel: "OK",
      onSave: closeSheet,
      children: (
        <p style={{ color: "#5B6661", margin: 0 }}>
          Add a bank (Money → Accounts) before you can add a card.
        </p>
      ),
    });
  }

  function open() {
    if (banks.length === 0) {
      openNoBankPrompt();
      return;
    }
    formRef.current = {
      bankId: banks[0].id,
      name: "",
      cutoffDayText: "1",
      dueOffsetDaysText: "0",
    };
    openForm();
  }

  async function handleSave() {
    const { bankId, name, cutoffDayText, dueOffsetDaysText } = formRef.current;
    if (!name.trim()) {
      openForm("Enter a card name.");
      return;
    }
    const cutoffDay = Number(cutoffDayText);
    if (!Number.isInteger(cutoffDay) || cutoffDay < 1 || cutoffDay > 31) {
      openForm("Enter a cut-off day between 1 and 31.");
      return;
    }
    const dueOffsetDays = Number(dueOffsetDaysText);
    if (!Number.isInteger(dueOffsetDays) || dueOffsetDays < 0) {
      openForm("Enter 0 or more due days.");
      return;
    }

    const input: CreateCardInput = {
      bankId,
      name: name.trim(),
      cutoffDay,
      dueOffsetDays,
    };
    const result = await createCard(input);
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    router.refresh();
    showToast("Card added.");
  }

  return (
    <button type="button" onClick={open} style={primaryButtonStyle}>
      + Add card
    </button>
  );
}
