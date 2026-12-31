"use client";

import { useEffect, useState } from "react";
import { cardStyle } from "@/components/money/styles";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // Dev builds don't content-hash _next/static/ chunk URLs the way production
    // does, so the service worker's cache-first strategy would serve stale JS
    // across rebuilds. Only register it in production.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }

    function onBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    return () =>
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
  }, []);

  if (!deferredPrompt) return null;

  async function handleInstall() {
    await deferredPrompt!.prompt();
    await deferredPrompt!.userChoice;
    setDeferredPrompt(null);
  }

  return (
    <button
      type="button"
      onClick={() => void handleInstall()}
      style={{
        ...cardStyle,
        display: "block",
        width: "100%",
        textAlign: "left",
        padding: "16px",
        fontWeight: 600,
        fontFamily: "inherit",
        fontSize: "inherit",
        color: "inherit",
        cursor: "pointer",
      }}
    >
      Install Sobie
    </button>
  );
}
