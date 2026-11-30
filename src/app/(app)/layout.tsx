import React from "react";
import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requirePageUser();

  const userName =
    (typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()) ||
    (typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()) ||
    user.email?.split("@")[0] ||
    "Developer";

  return (
    <AppShell
      userEmail={user.email || "unknown"}
      userName={userName}
    >
      {children}
    </AppShell>
  );
}
