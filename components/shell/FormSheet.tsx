"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useIsOffline } from "./offline-banner";

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FormSheet({
  title,
  wide,
  onClose,
  children,
  error,
  onSave,
  saveLabel,
  onDelete,
  deleteLabel = "Delete",
}: {
  title: string;
  wide: boolean;
  onClose: () => void;
  children?: ReactNode;
  error?: string;
  onSave: () => void;
  saveLabel: string;
  onDelete?: () => void;
  deleteLabel?: string;
}) {
  const offline = useIsOffline();
  const dialogRef = useRef<HTMLDivElement>(null);

  // Opening a sheet moves focus in (so a keyboard/screen-reader user isn't left on a trigger
  // behind an overlay they can no longer reach), Escape closes it, and Tab/Shift+Tab are
  // trapped to the sheet's own focusable elements so focus can't wander into the page behind it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusable = dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    (focusable[0] ?? dialog).focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [onClose]);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 5,
        background: "rgba(46,42,37,0.55)",
        display: "flex",
        flexDirection: "column",
        justifyContent: wide ? "center" : "flex-end",
        alignItems: "center",
        padding: wide ? "24px" : 0,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          width: "100%",
          maxWidth: wide ? "520px" : "none",
          maxHeight: wide ? "88%" : "92%",
          boxSizing: "border-box",
          overflowY: "auto",
          background: "#FFFFFF",
          borderRadius: wide ? "24px" : "24px 24px 0 0",
          padding: wide ? "28px" : "22px 18px",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
          boxShadow: "0 24px 60px rgba(46,42,37,0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: "'Fredoka', Inter, sans-serif",
              fontSize: "21px",
              fontWeight: 700,
            }}
          >
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: "44px",
              height: "44px",
              flexShrink: 0,
              border: 0,
              borderRadius: "22px",
              background: "#F1EBDD",
              color: "#3A3630",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <svg
              width={18}
              height={18}
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {children}

        {(error ??
          (offline
            ? "You're offline. Saves are paused until you're back online."
            : null)) && (
          <div
            role="alert"
            style={{
              fontSize: "13px",
              color: "#C15B43",
              fontWeight: 600,
              background: "#F6E2DB",
              borderRadius: "12px",
              padding: "10px 14px",
            }}
          >
            {error ??
              "You're offline. Saves are paused until you're back online."}
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={onSave}
            disabled={offline}
            style={{
              minHeight: "52px",
              border: 0,
              borderRadius: "14px",
              background: "#2E2A25",
              color: "#FFFFFF",
              fontFamily: "inherit",
              fontSize: "15px",
              fontWeight: 700,
              cursor: offline ? "not-allowed" : "pointer",
              opacity: offline ? 0.5 : 1,
            }}
          >
            {saveLabel}
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              disabled={offline}
              style={{
                minHeight: "44px",
                border: 0,
                background: "transparent",
                color: "#C15B43",
                fontFamily: "inherit",
                fontWeight: 600,
                cursor: offline ? "not-allowed" : "pointer",
                opacity: offline ? 0.5 : 1,
              }}
            >
              {deleteLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
