"use client";

import { useEffect, useState } from "react";

const PING_INTERVAL_MS = 15_000;
const PING_TIMEOUT_MS = 4_000;

// research.md §8: navigator.onLine alone is unreliable (true on a LAN with no WAN), so it's
// cross-checked with a lightweight ping to Supabase's own health endpoint.
export function useIsOffline() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function check() {
      if (!navigator.onLine) {
        if (!cancelled) setOffline(true);
        return;
      }
      try {
        await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
          cache: "no-store",
          signal: AbortSignal.timeout(PING_TIMEOUT_MS),
        });
        if (!cancelled) setOffline(false);
      } catch {
        if (!cancelled) setOffline(true);
      }
    }

    void check();
    const interval = setInterval(() => void check(), PING_INTERVAL_MS);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, []);

  return offline;
}

export function OfflineBanner() {
  const offline = useIsOffline();
  if (!offline) return null;

  return (
    <div
      role="status"
      style={{
        padding: "10px 16px",
        textAlign: "center",
        fontSize: "13px",
        fontWeight: 600,
        background: "#A3301F",
        color: "#FFFFFF",
      }}
    >
      You&apos;re offline. Changes can&apos;t be saved right now.
    </div>
  );
}
