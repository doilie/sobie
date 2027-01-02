"use client";

import { useRouter } from "next/navigation";
import { secondaryButtonStyle } from "@/components/money/styles";
import { useShell } from "@/components/shell/ShellContext";
import { deleteAccount } from "@/lib/actions/account";
import { createClient } from "@/lib/supabase/client";

function DeleteWarning() {
  return (
    <p style={{ fontSize: "14px", color: "#8A8F8B", margin: 0 }}>
      This hides all of your data right away. Sign back in within 30 days and
      everything is restored exactly as it was. After 30 days it&apos;s gone for
      good.
    </p>
  );
}

export function DeleteAccountSheet() {
  const { openSheet, closeSheet } = useShell();
  const router = useRouter();

  function openConfirm(error?: string) {
    openSheet({
      title: "Delete account",
      error,
      saveLabel: "Delete my account",
      onSave: () => void handleDelete(),
      children: <DeleteWarning />,
    });
  }

  async function handleDelete() {
    const result = await deleteAccount();
    if (!result.ok) {
      openConfirm(result.reason);
      return;
    }
    closeSheet();
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/sign-in");
  }

  return (
    <button
      type="button"
      onClick={() => openConfirm()}
      style={{ ...secondaryButtonStyle, color: "#C15B43", width: "100%" }}
    >
      Delete account
    </button>
  );
}
