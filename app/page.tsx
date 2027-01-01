"use client";

import { useState } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { useShell } from "@/components/shell/ShellContext";
import type { TabKey } from "@/components/shell/types";

function Hero() {
  const { showToast, openSheet, closeSheet } = useShell();

  return (
    <div className="mx-auto flex max-w-md flex-col gap-5 px-5 py-8">
      <div className="flex flex-col gap-1">
        <div className="text-[13px] font-semibold text-ink-muted">
          Payday in 9 days
        </div>
        <h1 className="font-heading text-[32px] font-semibold tracking-tight text-ink">
          Mon, Dec 21
        </h1>
      </div>

      <div className="flex flex-col gap-3 rounded-card bg-green p-5 text-white">
        <span className="text-[13px] font-semibold text-white/75">
          Spendable, today
        </span>
        <span className="flex items-baseline gap-1">
          <span className="font-heading text-[40px] font-semibold text-gold">
            ₱800.00
          </span>
          <span className="text-base font-bold text-white/75">/day</span>
        </span>
      </div>

      <button
        type="button"
        onClick={() =>
          showToast("Saved! All tidy.", {
            onUndo: () =>
              showToast("Undone. Back how it was.", { durationMs: 2500 }),
          })
        }
        className="rounded-control border border-border bg-white px-4 py-2 text-sm font-semibold text-ink"
      >
        Show toast
      </button>
      <button
        type="button"
        onClick={() =>
          openSheet({
            title: "Add money",
            saveLabel: "Save",
            onSave: closeSheet,
          })
        }
        className="rounded-control border border-border bg-white px-4 py-2 text-sm font-semibold text-ink"
      >
        Open sheet
      </button>
    </div>
  );
}

export default function Home() {
  const [active, setActive] = useState<TabKey>("envelopes");

  return (
    <AppShell active={active} onNavigate={setActive}>
      <Hero />
    </AppShell>
  );
}
