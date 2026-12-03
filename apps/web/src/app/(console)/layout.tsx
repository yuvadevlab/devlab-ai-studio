import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ConsoleAuthGuard } from "@/components/console-auth-guard";
import { StudioShell } from "@/components/studio-shell";
import { getServerAuth } from "@/lib/server-auth";

// eslint-disable-next-line react-refresh/only-export-components
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ConsoleLayout({ children }: { children: ReactNode }) {
  const auth = await getServerAuth();

  return (
    <ConsoleAuthGuard initialToken={auth?.token ?? null}>
      <StudioShell>{children}</StudioShell>
    </ConsoleAuthGuard>
  );
}
