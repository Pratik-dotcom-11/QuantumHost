import { getPublicEnv } from "@/lib/env";

export interface GoogleAuthStatus {
  configured: boolean;
  supabaseProjectId: string;
  supabaseCallbackUrl: string;
  instructions: {
    supabaseDashboardUrl: string;
    supabaseUrlConfigUrl: string;
    googleCloudConsoleUrl: string;
    appUrl: string;
  };
  message: string;
}

const cachedStatuses = new Map<string, { status: GoogleAuthStatus; expiresAt: number }>();

export function extractSupabaseProjectId(supabaseUrl: string): string {
  try {
    const url = new URL(supabaseUrl);
    const parts = url.hostname.split(".");
    if (parts.length >= 3 && parts[1] === "supabase" && parts[2] === "co") {
      return parts[0] || "unknown-project";
    }
    return parts[0] || "unknown-project";
  } catch {
    return "unknown-project";
  }
}

export function getSupabaseCallbackUrl(supabaseUrl: string): string {
  try {
    const url = new URL(supabaseUrl);
    return `${url.origin}/auth/v1/callback`;
  } catch {
    return "https://your-project.supabase.co/auth/v1/callback";
  }
}

/**
 * Probes Supabase GoTrue to verify whether the Google OAuth provider is enabled.
 */
export async function probeSupabaseGoogleProvider(supabaseUrl: string): Promise<{
  enabled: boolean;
  errorDetail?: string;
}> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const probeUrl = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/authorize?provider=google`;
    const response = await fetch(probeUrl, {
      method: "GET",
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "application/json, text/plain, */*",
      },
    });

    clearTimeout(timeout);

    if (response.status === 400) {
      const text = await response.text();
      if (text.includes("Unsupported provider") || text.includes("validation_failed")) {
        return { enabled: false, errorDetail: "provider_not_enabled" };
      }
    }

    const location = response.headers.get("location");
    if (
      (location && location.includes("accounts.google.com")) ||
      response.status === 302 ||
      response.status === 303 ||
      response.status === 307 ||
      response.status === 200
    ) {
      return { enabled: true };
    }

    return { enabled: false, errorDetail: `status_${response.status}` };
  } catch (err) {
    return {
      enabled: false,
      errorDetail: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function checkGoogleAuthStatus(
  forceFresh = false,
  requestOrigin?: string
): Promise<GoogleAuthStatus> {
  const { supabaseUrl, appUrl } = getPublicEnv();
  const effectiveAppUrl = (requestOrigin || appUrl).replace(/\/+$/, "");

  const now = Date.now();
  const cached = cachedStatuses.get(effectiveAppUrl);
  if (!forceFresh && cached && cached.expiresAt > now) {
    return cached.status;
  }

  const projectId = extractSupabaseProjectId(supabaseUrl);
  const supabaseCallbackUrl = getSupabaseCallbackUrl(supabaseUrl);
  const probe = await probeSupabaseGoogleProvider(supabaseUrl);

  const status: GoogleAuthStatus = {
    configured: probe.enabled,
    supabaseProjectId: projectId,
    supabaseCallbackUrl,
    instructions: {
      supabaseDashboardUrl: `https://supabase.com/dashboard/project/${projectId}/auth/providers`,
      supabaseUrlConfigUrl: `https://supabase.com/dashboard/project/${projectId}/auth/url-configuration`,
      googleCloudConsoleUrl: "https://console.cloud.google.com/apis/credentials",
      appUrl: effectiveAppUrl,
    },
    message: probe.enabled
      ? "Google sign-in is ready."
      : "Google authentication is not enabled yet in your Supabase project (HTTP 400: Unsupported provider). Configure Google OAuth Client ID and Secret in Supabase Dashboard -> Authentication -> Providers -> Google.",
  };

  cachedStatuses.set(effectiveAppUrl, { status, expiresAt: now + 30_000 });
  return status;
}

export function clearGoogleAuthStatusCache(): void {
  cachedStatuses.clear();
}
