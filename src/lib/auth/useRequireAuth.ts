"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "./useUser";

/**
 * Hook that redirects unauthenticated users to /login.
 * Returns the same shape as useUser() so callers can consume
 * the user object without an extra hook call.
 *
 * Usage inside a client component:
 *   const { user, loading } = useRequireAuth();
 */
export function useRequireAuth(redirectTo = "/login") {
  const { user, loading, signOut } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push(redirectTo);
    }
  }, [loading, user, router, redirectTo]);

  return { user, loading, signOut };
}
