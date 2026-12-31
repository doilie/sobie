"use client";

import { useRouter } from "next/navigation";
import { primaryButtonStyle } from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { confirmRollover } from "@/lib/actions/rollover";
import type { RolloverPlan } from "@/lib/engine/rollover";

export type RolloverLineDisplay = { label: string; amountFormatted: string };

// SP-4: the confirm screen shows every move and bank transfer and runs only after the owner
// confirms - the plan shown here is exactly what's sent back to confirmRollover, which
// re-validates it against current balances before writing anything.
export function RolloverSheet({
  periodId,
  periodLabel,
  plan,
  lines,
}: {
  periodId: string;
  periodLabel: string;
  plan: RolloverPlan;
  lines: RolloverLineDisplay[];
}) {
  const { showToast, openSheet, closeSheet } = useShell();
  const router = useRouter();

  function openPreview(error?: string) {
    openSheet({
      title: `Roll over ${periodLabel}`,
      error,
      saveLabel: "Confirm",
      onSave: () => void handleConfirm(),
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {lines.map((line, index) => (
            <div
              key={index}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                padding: "10px 0",
                borderTop: index > 0 ? "1px solid #ECE7DC" : undefined,
              }}
            >
              <span>{line.label}</span>
              <span style={{ fontWeight: 700 }}>{line.amountFormatted}</span>
            </div>
          ))}
        </div>
      ),
    });
  }

  async function handleConfirm() {
    const result = await confirmRollover({ periodId, plan });
    if (!result.ok) {
      openPreview(result.reason);
      return;
    }
    closeSheet();
    showToast("Rolled over.");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={() => openPreview()}
      style={primaryButtonStyle}
    >
      Roll over {periodLabel}
    </button>
  );
}
