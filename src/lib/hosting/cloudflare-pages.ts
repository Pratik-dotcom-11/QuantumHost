import crypto from "node:crypto";
import { getMimeType } from "@/lib/mime";

const CLOUDFLARE_API_BASE = "https://api.cloudflare.com/client/v4";

export interface CloudflarePagesConfig {
  accountId: string;
  apiToken: string;
  projectPrefix: string;
}

export interface CloudflarePagesDeploymentResult {
  id: string;
  url: string;
  projectName: string;
  aliases: string[];
  latestStageStatus: string | null;
}

export function getCloudflarePagesConfig(): CloudflarePagesConfig | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !apiToken) return null;

  const projectPrefix = (process.env.CLOUDFLARE_PAGES_PROJECT_PREFIX?.trim() || "qh")
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/^-+|-+$/g, "");

  return {
    accountId,
    apiToken,
    projectPrefix: projectPrefix || "qh",
  };
}

export function isCloudflarePagesConfigured(): boolean {
  return getCloudflarePagesConfig() !== null;
}

export function normalizePagesProjectName(slug: string, prefix = "qh"): string {
  const cleanSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  const combined = prefix ? `${prefix}-${cleanSlug}` : cleanSlug;
  return combined.slice(0, 58).replace(/-+$/g, "") || "quantumhost-site";
}

/**
 * Computes deterministic 32-char asset hash key per file matching Cloudflare
 * Pages Direct Upload manifest requirements (`hash(base64(bytes) + ext)`).
 */
export function buildCloudflarePagesAssetKey(relPath: string, bytes: Uint8Array): string {
  const ext = relPath.includes(".") ? relPath.slice(relPath.lastIndexOf(".") + 1).toLowerCase() : "";
  const base64 = Buffer.from(bytes).toString("base64");
  return crypto
    .createHash("sha256")
    .update(`${base64}${ext}`)
    .digest("hex")
    .slice(0, 32);
}

async function cfPagesRequest<T>(
  apiToken: string,
  path: string,
  init: RequestInit
): Promise<T> {
  const res = await fetch(`${CLOUDFLARE_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiToken}`,
      ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(30000),
  });

  const json = (await res.json()) as {
    success?: boolean;
    errors?: Array<{ code?: number; message?: string }>;
    result?: T;
  };

  if (!res.ok || !json.success || !json.result) {
    const errMsg =
      json.errors?.map((e) => e.message).filter(Boolean).join("; ") ||
      `Cloudflare Pages API returned HTTP ${res.status}`;
    const err = new Error(errMsg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return json.result;
}

async function ensurePagesProject(cfg: CloudflarePagesConfig, projectName: string): Promise<void> {
  try {
    await cfPagesRequest<Record<string, unknown>>(
      cfg.apiToken,
      `/accounts/${encodeURIComponent(cfg.accountId)}/pages/projects/${encodeURIComponent(projectName)}`,
      { method: "GET" }
    );
  } catch (err) {
    const status = (err as { status?: number })?.status;
    if (status !== 404) {
      throw err;
    }

    await cfPagesRequest<Record<string, unknown>>(
      cfg.apiToken,
      `/accounts/${encodeURIComponent(cfg.accountId)}/pages/projects`,
      {
        method: "POST",
        body: JSON.stringify({
          name: projectName,
          production_branch: "main",
        }),
      }
    );
  }
}

export async function deployFilesToCloudflarePages(input: {
  projectSlug: string;
  files: Array<{ path: string; bytes: Uint8Array; contentType?: string }>;
}): Promise<CloudflarePagesDeploymentResult> {
  const cfg = getCloudflarePagesConfig();
  if (!cfg) {
    throw new Error(
      "Cloudflare Pages Direct Upload requires CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN."
    );
  }

  const projectName = normalizePagesProjectName(input.projectSlug, cfg.projectPrefix);
  await ensurePagesProject(cfg, projectName);

  const tokenRes = await cfPagesRequest<{ jwt: string }>(
    cfg.apiToken,
    `/accounts/${encodeURIComponent(cfg.accountId)}/pages/projects/${encodeURIComponent(
      projectName
    )}/upload-token`,
    { method: "GET" }
  );

  const manifest: Record<string, string> = {};
  const assetByKey = new Map<string, { path: string; bytes: Uint8Array; contentType: string }>();

  for (const file of input.files) {
    const normalizedPath = "/" + file.path.replace(/^\/+/, "");
    const key = buildCloudflarePagesAssetKey(normalizedPath, file.bytes);
    manifest[normalizedPath] = key;
    if (!assetByKey.has(key)) {
      assetByKey.set(key, {
        path: normalizedPath,
        bytes: file.bytes,
        contentType: file.contentType || getMimeType(file.path),
      });
    }
  }

  const allHashes = Array.from(assetByKey.keys());
  const missingHashes = await cfPagesRequest<string[]>(
    tokenRes.jwt,
    "/pages/assets/check-missing",
    {
      method: "POST",
      body: JSON.stringify({ hashes: allHashes }),
    }
  );

  if (missingHashes.length > 0) {
    const uploadPayload = missingHashes
      .map((hash) => {
        const asset = assetByKey.get(hash);
        if (!asset) return null;
        return {
          key: hash,
          value: Buffer.from(asset.bytes).toString("base64"),
          metadata: { contentType: asset.contentType },
          base64: true,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    // Upload in batches of 50 to respect Cloudflare Pages payload limits
    for (let i = 0; i < uploadPayload.length; i += 50) {
      await cfPagesRequest<boolean>(tokenRes.jwt, "/pages/assets/upload", {
        method: "POST",
        body: JSON.stringify(uploadPayload.slice(i, i + 50)),
      });
    }
  }

  await cfPagesRequest<boolean>(tokenRes.jwt, "/pages/assets/upsert-hashes", {
    method: "POST",
    body: JSON.stringify({ hashes: allHashes }),
  });

  const formData = new FormData();
  formData.append("manifest", JSON.stringify(manifest));

  const created = await cfPagesRequest<{
    id: string;
    url: string;
    aliases?: string[];
    latest_stage?: { name?: string; status?: string };
  }>(
    cfg.apiToken,
    `/accounts/${encodeURIComponent(cfg.accountId)}/pages/projects/${encodeURIComponent(
      projectName
    )}/deployments`,
    {
      method: "POST",
      body: formData,
    }
  );

  return {
    id: created.id,
    url: created.url,
    projectName,
    aliases: created.aliases ?? [],
    latestStageStatus: created.latest_stage?.status ?? null,
  };
}
