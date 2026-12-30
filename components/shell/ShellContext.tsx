"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastState = { message: string; onUndo?: () => void };

type SheetState = {
  title: string;
  children?: ReactNode;
  error?: string;
  onSave: () => void;
  saveLabel: string;
  onDelete?: () => void;
  deleteLabel?: string;
};

type ShellApi = {
  // durationMs matches the prototype: 6000ms for a normal confirmation, 2500ms after undo.
  showToast: (
    message: string,
    options?: { onUndo?: () => void; durationMs?: number },
  ) => void;
  closeToast: () => void;
  openSheet: (sheet: SheetState) => void;
  closeSheet: () => void;
};

const ShellCtx = createContext<ShellApi | null>(null);

export function useShell(): ShellApi {
  const ctx = useContext(ShellCtx);
  if (!ctx) throw new Error("useShell() must be used inside <ShellProvider>");
  return ctx;
}

export function useShellState() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback<ShellApi["showToast"]>((message, options) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, onUndo: options?.onUndo });
    timer.current = setTimeout(
      () => setToast(null),
      options?.durationMs ?? 6000,
    );
  }, []);

  const closeSheet = useCallback(() => setSheet(null), []);
  const openSheet = useCallback((next: SheetState) => setSheet(next), []);

  const api: ShellApi = { showToast, closeToast, openSheet, closeSheet };
  return { api, toast, sheet };
}

export { ShellCtx };
