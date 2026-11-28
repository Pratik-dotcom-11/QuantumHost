import { getPublicEnv, getServerSupabaseServiceKey } from "@/lib/env";

export interface GitHubAuthStatus {
  configured: boolean;
  mode: "supabase" | "direct" | "unconfigured";
  supabaseConfigured: boolean;
  directConfigured: boolean;
  hasGitHubClientCredentials: boolean;
  hasServiceRoleKey: boolean;
  detectedIssue?: "provider_not_enabled" | "invalid_client_id" | null;
  detectedClientId?: string | null;
  supabaseProjectId: string;
  supabaseCallbackUrl: string;
  directCallbackUrl: string;
  instructions: {
    supabaseDashboardUrl: string;
    githubNewAppUrl: string;
    appUrl: string;
  };
  message: string;
}

// In-memory cache for probe results keyed by origin to avoid excessive remote calls (30s TTL)
const cachedStatuses = new Map<string, { status: GitHubAuthStatus; expiresAt: number }>();

export function extractSupabaseProjectId(supabaseUrl: string): string {
  try {
    const url = new URL(supabaseUrl);
    const hostname = url.hostname;
    const parts = hostname.split(".");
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

export function isValidGitHubOAuthClientId(clientId: string): boolean {
  const trimmed = clientId.trim();
  if (!trimmed || trimmed.length < 10) return false;
  if (trimmed.includes("@") || /\s/.test(trimmed)) return false;
  return /^[a-zA-Z0-9._-]+$/.test(trimmed);
}

/**
 * Checks whether Supabase GoTrue has GitHub OAuth provider enabled with a valid Client ID.
 * - If GoTrue returns HTTP 400 (`Unsupported provider`), provider is disabled.
 * - If GoTrue returns HTTP 302 to GitHub with an email/malformed `client_id`,
 *   intercept it before redirecting the user to GitHub's 404 page.
 */
export async function probeSupabaseGitHubProvider(supabaseUrl: string): Promise<{
  enabled: boolean;
  errorDetail?: string;
  detectedClientId?: string;
}> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const probeUrl = `${supabaseUrl.replace(/\/+$/, "")}/auth/v1/authorize?provider=github`;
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
    if (location && location.includes("github.com/login/oauth/authorize")) {
      try {
        const authorizeUrl = new URL(location);
        const clientId = authorizeUrl.searchParams.get("client_id")?.trim() ?? "";
        if (!isValidGitHubOAuthClientId(clientId)) {
          return {
            enabled: false,
            errorDetail: "invalid_client_id",
            detectedClientId: clientId,
          };
        }
      } catch {
        return { enabled: false, errorDetail: "invalid_authorize_url" };
      }
      return { enabled: true };
    }

    if (response.status === 302 || response.status === 303 || response.status === 307 || response.status === 200) {
      return { enabled: true };
    }

    return { enabled: false, errorDetail: `status_${response.status}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { enabled: false, errorDetail: msg };
  }
}

export async function checkGitHubAuthStatus(
  forceFresh = false,
  requestOrigin?: string
): Promise<GitHubAuthStatus> {
  const { supabaseUrl, appUrl } = getPublicEnv();
  const effectiveAppUrl = (requestOrigin || appUrl).replace(/\/+$/, "");

  const now = Date.now();
  const cached = cachedStatuses.get(effectiveAppUrl);
  if (!forceFresh && cached && cached.expiresAt > now) {
    return cached.status;
  }

  const projectId = extractSupabaseProjectId(supabaseUrl);
  const supabaseCallbackUrl = getSupabaseCallbackUrl(supabaseUrl);
  const directCallbackUrl = `${effectiveAppUrl}/api/auth/github/callback`;

  const hasGitHubClientCredentials = Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
  );
  const hasServiceRoleKey = Boolean(getServerSupabaseServiceKey());

  const directConfigured = hasGitHubClientCredentials && hasServiceRoleKey;

  const probe = await probeSupabaseGitHubProvider(supabaseUrl);
  const supabaseConfigured = probe.enabled;

  const configured = supabaseConfigured || directConfigured;
  let mode: "supabase" | "direct" | "unconfigured" = "unconfigured";
  if (supabaseConfigured) {
    mode = "supabase";
  } else if (directConfigured) {
    mode = "direct";
  }

  let detectedIssue: GitHubAuthStatus["detectedIssue"] = null;
  let message = "GitHub sign-in is ready.";

  if (!configured) {
    if (probe.errorDetail === "invalid_client_id") {
      detectedIssue = "invalid_client_id";
      message = probe.detectedClientId
        ? `GitHub returned 404 because Supabase's GitHub Client ID is set to "${probe.detectedClientId}" instead of a GitHub OAuth App Client ID (looks like Ov23li... or 20-char hex — do not use your email address).`
        : "GitHub returned 404 because Supabase's GitHub Client ID is missing or invalid.";
    } else if (hasGitHubClientCredentials && !hasServiceRoleKey) {
      detectedIssue = "provider_not_enabled";
      message =
        "GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET are set, but SUPABASE_SERVICE_ROLE_KEY is missing for direct login. Either add SUPABASE_SERVICE_ROLE_KEY or enable GitHub in your Supabase Dashboard.";
    } else {
      detectedIssue = "provider_not_enabled";
      message =
        "GitHub authentication is not enabled yet in your Supabase project (HTTP 400: Unsupported provider). Enable GitHub under Authentication -> Providers in your Supabase Dashboard.";
    }
  }

  const status: GitHubAuthStatus = {
    configured,
    mode,
    supabaseConfigured,
    directConfigured,
    hasGitHubClientCredentials,
    hasServiceRoleKey,
    detectedIssue,
    detectedClientId: probe.detectedClientId ?? null,
    supabaseProjectId: projectId,
    supabaseCallbackUrl,
    directCallbackUrl,
    instructions: {
      supabaseDashboardUrl: `https://supabase.com/dashboard/project/${projectId}/auth/providers`,
      githubNewAppUrl: "https://github.com/settings/applications/new",
      appUrl: effectiveAppUrl,
    },
    message,
  };

  cachedStatuses.set(effectiveAppUrl, {
    status,
    expiresAt: now + 30000,
  });

  return status;
}

export function clearGitHubAuthStatusCache(): void {
  cachedStatuses.clear();
}
