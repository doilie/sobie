import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { RoutedAppShell } from "@/components/shell/RoutedAppShell";
import { createClient } from "@/lib/supabase/server";

// Every (app) route reads the session cookie to gate on auth, so none of them can be
// statically prerendered under next.config.ts's cacheComponents.
export const instant = false;

export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/sign-in");

  return <RoutedAppShell>{children}</RoutedAppShell>;
}
