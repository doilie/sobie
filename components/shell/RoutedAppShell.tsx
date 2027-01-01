"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "./AppShell";
import type { TabKey } from "./types";

const TAB_KEYS: TabKey[] = [
  "spend",
  "cards",
  "budget",
  "accounts",
  "envelopes",
  "more",
];

function tabFromPathname(pathname: string): TabKey {
  const segment = pathname.split("/")[1];
  return (TAB_KEYS as string[]).includes(segment)
    ? (segment as TabKey)
    : "spend";
}

// Real routed pages (one per tab, under app/(app)/) drive AppShell from the URL instead of
// local state, unlike the unauthenticated demo at app/page.tsx that exercises the shell itself.
export function RoutedAppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <AppShell
      active={tabFromPathname(pathname)}
      onNavigate={(key) => router.push(`/${key}`)}
    >
      {children}
    </AppShell>
  );
}
