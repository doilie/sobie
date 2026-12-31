import Link from "next/link";
import { cardStyle } from "@/components/money/styles";
import { InstallPrompt } from "@/components/shell/install-prompt";

const LINKS = [
  { href: "/more/account", label: "Account" },
  { href: "/more/settings", label: "Settings" },
  { href: "/more/history", label: "History" },
  { href: "/more/setup", label: "Setup guide" },
];

export default function MorePage() {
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
        More
      </h1>
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            style={{
              ...cardStyle,
              display: "block",
              padding: "16px",
              fontWeight: 600,
              color: "inherit",
              textDecoration: "none",
            }}
          >
            {link.label}
          </Link>
        ))}
      </div>
      <InstallPrompt />
    </div>
  );
}
