"use client";

import { useRouter } from "next/navigation";
import { useRef, type MutableRefObject } from "react";
import {
  inputStyle,
  labelStyle,
  primaryButtonStyle,
} from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import {
  addPayrollDate,
  type AddPayrollDateInput,
} from "@/lib/actions/payrolls";

function PaydayFields({
  initial,
  formRef,
}: {
  initial: AddPayrollDateInput;
  formRef: MutableRefObject<AddPayrollDateInput>;
}) {
  return (
    <label style={labelStyle}>
      Payday
      <input
        style={inputStyle}
        type="date"
        defaultValue={initial.payDate}
        onChange={(e) => {
          formRef.current.payDate = e.target.value;
        }}
      />
    </label>
  );
}

export function AddPaydayButton() {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();
  const formRef = useRef<AddPayrollDateInput>({
    payDate: new Date().toISOString().slice(0, 10),
  });

  function openForm(error?: string) {
    openSheet({
      title: "Add a payday",
      error,
      saveLabel: "Save",
      onSave: () => void handleSave(),
      children: <PaydayFields initial={formRef.current} formRef={formRef} />,
    });
  }

  async function handleSave() {
    const result = await addPayrollDate(formRef.current);
    if (!result.ok) {
      openForm(result.reason);
      return;
    }
    closeSheet();
    showToast("Payday added.");
    router.refresh();
  }

  return (
    <button type="button" onClick={() => openForm()} style={primaryButtonStyle}>
      Add a payday
    </button>
  );
}
