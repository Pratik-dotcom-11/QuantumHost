import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const getRequestSupabaseClient = cache(async () => createClient());

export const getAuthenticatedUser = cache(async () => {
  const supabase = await getRequestSupabaseClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null };
  }

  return { supabase, user };
});

/**
 * Fast per-request authenticated user resolution for Server Components.
 * Middleware (`src/proxy.ts`) already validates JWT claims and Supabase RLS enforces
 * the signed JWT on every query, so reading verified JWT claims avoids an extra
 * round-trip to the Supabase Auth server during page navigation when claims exist.
 */
const getCachedPageAuth = cache(async () => {
  const supabase = await getRequestSupabaseClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as Record<string, unknown> | undefined;

  if (claims && typeof claims.sub === "string" && claims.sub) {
    const email = typeof claims.email === "string" ? claims.email : "";
    const userMetadata =
      claims.user_metadata && typeof claims.user_metadata === "object"
        ? (claims.user_metadata as Record<string, unknown>)
        : {};
    const appMetadata =
      claims.app_metadata && typeof claims.app_metadata === "object"
        ? (claims.app_metadata as Record<string, unknown>)
        : {};

    const fastUser = {
      id: claims.sub,
      email,
      user_metadata: userMetadata,
      app_metadata: appMetadata,
      aud: typeof claims.aud === "string" ? claims.aud : "authenticated",
      role: typeof claims.role === "string" ? claims.role : "authenticated",
    } as User;

    return { supabase, user: fastUser };
  }

  return getAuthenticatedUser();
});

export async function requirePageUser() {
  const { supabase, user } = await getCachedPageAuth();
  if (!user) {
    redirect("/login");
  }
  return { supabase, user };
}

export async function requireApiUser() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    return {
      supabase,
      user: null,
      unauthorizedResponse: NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      ),
    };
  }

  return { supabase, user, unauthorizedResponse: null };
}
