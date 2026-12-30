"use client";

import type { CSSProperties } from "react";
import { TABS, type TabKey } from "./types";

export function Nav({
  wide,
  active,
  onNavigate,
}: {
  wide: boolean;
  active: TabKey;
  onNavigate: (key: TabKey) => void;
}) {
  const navStyle: CSSProperties = wide
    ? {
        width: "244px",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        padding: "24px 16px",
        boxSizing: "border-box",
        background: "#1B1B1F",
      }
    : {
        order: 2,
        flexShrink: 0,
        display: "flex",
        background: "#FFFFFF",
        borderTop: "1px solid #E4E1D8",
        padding: "2px 4px",
      };

  return (
    <nav aria-label="Main" style={navStyle}>
      {wide && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "10px",
            padding: "6px 12px 28px",
          }}
        >
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="10" fill="#F2B544" />
            <path
              d="M9 12h16v11H9z M9 12l8 6 8-6"
              fill="none"
              stroke="#1B1B1F"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          </svg>
          <span
            style={{
              fontFamily: "'Fredoka', Inter, sans-serif",
              fontSize: "21px",
              fontWeight: 700,
              color: "#FFFFFF",
            }}
          >
            Sobie
          </span>
        </div>
      )}
      {TABS.map((tab) => {
        const on = tab.key === active;
        const style: CSSProperties = wide
          ? {
              display: "flex",
              alignItems: "center",
              gap: "12px",
              width: "100%",
              minHeight: "46px",
              padding: "0 14px",
              border: 0,
              borderRadius: "12px",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: "14px",
              fontWeight: 600,
              textAlign: "left",
              background: on ? "#F2B544" : "transparent",
              color: on ? "#1B1B1F" : "rgba(255,255,255,0.78)",
            }
          : {
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "3px",
              minHeight: "62px",
              border: 0,
              background: "transparent",
              cursor: "pointer",
              fontFamily: "inherit",
              fontSize: "11px",
              fontWeight: on ? 700 : 600,
              color: on ? "#1B1B1F" : "#5B6661",
            };
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onNavigate(tab.key)}
            aria-current={on ? "page" : undefined}
            style={style}
          >
            <svg
              width={22}
              height={22}
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d={tab.d} />
            </svg>
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
