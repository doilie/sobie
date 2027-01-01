"use client";

import type { CSSProperties, ReactNode } from "react";
import { FormSheet } from "./FormSheet";
import { Nav } from "./Nav";
import { OfflineBanner } from "./offline-banner";
import { ShellCtx, useShellState } from "./ShellContext";
import { Toast } from "./Toast";
import type { TabKey } from "./types";
import { useWide } from "./useWide";

export function AppShell({
  active,
  onNavigate,
  children,
}: {
  active: TabKey;
  onNavigate: (key: TabKey) => void;
  children: ReactNode;
}) {
  const wide = useWide();
  const { api, toast, sheet } = useShellState();

  const rootStyle: CSSProperties = {
    display: "flex",
    flexDirection: wide ? "row" : "column",
    height: "100vh",
    position: "relative",
    overflow: "hidden",
    background: "#FAF8F2",
    color: "#3A3630",
    fontFamily: "Inter, system-ui, sans-serif",
  };

  return (
    <ShellCtx.Provider value={api}>
      <div style={rootStyle}>
        <Nav wide={wide} active={active} onNavigate={onNavigate} />
        <main style={{ flex: 1, minWidth: 0, minHeight: 0, overflowY: "auto" }}>
          <OfflineBanner />
          {children}
        </main>
        {toast && (
          <Toast message={toast.message} wide={wide} onUndo={toast.onUndo} />
        )}
        {sheet && <FormSheet {...sheet} wide={wide} onClose={api.closeSheet} />}
      </div>
    </ShellCtx.Provider>
  );
}
