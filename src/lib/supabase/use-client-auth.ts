"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Lightweight client-side session check so public marketing pages can remain
 * statically prerendered (no SSR cookies() opt-out or Supabase network round-trip).
 */
export function useClientAuth(initialAuthenticated = false): boolean {
  const [isAuthenticated, setIsAuthenticated] = useState(initialAuthenticated);

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (active) {
          setIsAuthenticated(Boolean(data.session));
        }
      })
      .catch(() => {
        // Ignore transient client storage errors
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setIsAuthenticated(Boolean(session));
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return isAuthenticated;
}
