const VERCEL_API_BASE = "https://api.vercel.com";

export interface VercelStaticConfig {
  token: string;
  teamId?: string;
}

export interface VercelStaticDeploymentResult {
  id: string;
  url: string;
  productionUrl: string;
  projectName: string;
}

export function getVercelStaticConfig(): VercelStaticConfig | null {
  const token = process.env.VERCEL_TOKEN?.trim();
  if (!token) return null;
  const teamId = process.env.VERCEL_TEAM_ID?.trim() || undefined;
  return { token, teamId };
}

export function isVercelStaticConfigured(): boolean {
  return getVercelStaticConfig() !== null;
}

export function normalizeVercelProjectName(slug: string): string {
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean.slice(0, 100) || "quantumhost-site";
}

export async function deployFilesToVercelStatic(input: {
  projectSlug: string;
  files: Array<{ path: string; bytes: Uint8Array; contentType?: string }>;
  environment: "production" | "preview";
}): Promise<VercelStaticDeploymentResult> {
  const cfg = getVercelStaticConfig();
  if (!cfg) {
    throw new Error("Vercel static deployment requires VERCEL_TOKEN.");
  }

  const projectName = normalizeVercelProjectName(input.projectSlug);
  const query = cfg.teamId ? `?teamId=${encodeURIComponent(cfg.teamId)}` : "";

  const vercelFiles = input.files.map((f) => ({
    file: f.path.replace(/^\/+/, ""),
    data: Buffer.from(f.bytes).toString("base64"),
    encoding: "base64" as const,
  }));

  const res = await fetch(`${VERCEL_API_BASE}/v13/deployments${query}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: projectName,
      target: input.environment === "production" ? "production" : undefined,
      files: vercelFiles,
      projectSettings: {
        framework: null,
      },
    }),
    signal: AbortSignal.timeout(45000),
  });

  const json = (await res.json()) as {
    id?: string;
    url?: string;
    alias?: string[];
    error?: { message?: string; code?: string };
  };

  if (!res.ok || !json.id || !json.url) {
    throw new Error(json.error?.message || `Vercel deployment API returned HTTP ${res.status}`);
  }

  const previewUrl = json.url.startsWith("http") ? json.url : `https://${json.url}`;
  const aliasHost = json.alias?.[0];
  const productionUrl = aliasHost
    ? aliasHost.startsWith("http")
      ? aliasHost
      : `https://${aliasHost}`
    : previewUrl;

  return {
    id: json.id,
    url: previewUrl,
    productionUrl,
    projectName,
  };
}
