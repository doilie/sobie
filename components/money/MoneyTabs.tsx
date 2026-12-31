import Link from "next/link";
import type { CSSProperties } from "react";

const pillStyle: CSSProperties = {
  display: "inline-block",
  minHeight: "44px",
  lineHeight: "44px",
  padding: "0 16px",
  borderRadius: "22px",
  fontSize: "13px",
  fontWeight: 600,
  textDecoration: "none",
};

const TABS = [
  { key: "accounts", label: "Accounts", href: "/money" },
  { key: "funds", label: "Funds", href: "/money?tab=funds" },
] as const;

export function MoneyTabs({ active }: { active: "accounts" | "funds" }) {
  return (
    <div style={{ display: "flex", gap: "8px" }}>
      {TABS.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={on ? "page" : undefined}
            style={{
              ...pillStyle,
              border: "1px solid " + (on ? "#123D33" : "#DAD6CB"),
              background: on ? "#123D33" : "#FFFFFF",
              color: on ? "#FFFFFF" : "#16211D",
            }}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
