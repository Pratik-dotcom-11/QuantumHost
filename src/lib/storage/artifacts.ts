import fs from "node:fs/promises";
import path from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getServerSupabaseServiceKey } from "@/lib/env";
import { getMimeType } from "@/lib/mime";
import { createAdminClient } from "@/lib/supabase/admin";
import type { StorageProviderType } from "@/types/database";

export function resolveStorageProvider(): StorageProviderType {
  const raw = process.env.ARTIFACT_STORAGE_PROVIDER?.trim().toLowerCase();
  if (raw === "s3" || raw === "supabase") {
    return raw;
  }
  if (raw === "local") {
    // On serverless Vercel with a service role key, avoid ephemeral local storage unless no Supabase bucket is usable
    if (process.env.VERCEL === "1" && getServerSupabaseServiceKey()) {
      return "supabase";
    }
    return "local";
  }

  if (
    process.env.S3_BUCKET?.trim() &&
    process.env.S3_ACCESS_KEY_ID?.trim() &&
    process.env.S3_SECRET_ACCESS_KEY?.trim()
  ) {
    return "s3";
  }

  if (process.env.VERCEL === "1" && getServerSupabaseServiceKey()) {
    return "supabase";
  }

  return "local";
}

function getLocalStorageRoot(): string {
  const configured = process.env.LOCAL_STORAGE_DIR?.trim() || ".quantumhost-storage";
  return path.resolve(process.cwd(), configured);
}

function getS3Client(): { client: S3Client; bucket: string } {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const region = process.env.S3_REGION?.trim() || "auto";
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY are required when ARTIFACT_STORAGE_PROVIDER=s3."
    );
  }

  const client = new S3Client({
    region,
    endpoint: endpoint || undefined,
    forcePathStyle: Boolean(endpoint),
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return { client, bucket };
}

async function walkDirectory(rootDir: string, currentDir = rootDir): Promise<string[]> {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.isSymbolicLink()) continue;
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkDirectory(rootDir, fullPath)));
    } else if (entry.isFile()) {
      files.push(path.relative(rootDir, fullPath).replace(/\\/g, "/"));
    }
  }

  return files;
}

const STORAGE_UPLOAD_CONCURRENCY = 12;

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        await worker(items[idx]!);
      }
    })
  );
}

export interface UploadArtifactResult {
  provider: StorageProviderType;
  artifactKey: string;
  sizeBytes: number;
  fileCount: number;
}

export async function uploadArtifactDirectory(
  projectId: string,
  deploymentId: string,
  outputDir: string,
  maxBytes = 52_428_800
): Promise<UploadArtifactResult> {
  const provider = resolveStorageProvider();
  const artifactKey = `${projectId}/${deploymentId}`;
  const files = await walkDirectory(outputDir);

  if (files.length === 0) {
    throw new Error("Build output directory contains no files to deploy.");
  }

  let totalBytes = 0;
  const manifest: Record<string, { size: number; contentType: string }> = {};

  for (const relPath of files) {
    const absPath = path.join(outputDir, relPath);
    const stat = await fs.stat(absPath);
    totalBytes += stat.size;
    if (totalBytes > maxBytes) {
      throw new Error(
        `Artifact size exceeds limit (${maxBytes} bytes). Reduce bundle output size.`
      );
    }
    manifest[relPath] = {
      size: stat.size,
      contentType: getMimeType(relPath),
    };
  }

  const manifestBuffer = Buffer.from(JSON.stringify({ files: manifest }, null, 2), "utf8");

  if (provider === "local") {
    const targetRoot = path.join(getLocalStorageRoot(), artifactKey);
    await fs.mkdir(targetRoot, { recursive: true });
    for (const relPath of files) {
      const src = path.join(outputDir, relPath);
      const dest = path.join(targetRoot, relPath);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.copyFile(src, dest);
    }
    await fs.writeFile(path.join(targetRoot, "__qh_manifest.json"), manifestBuffer);
    return { provider, artifactKey, sizeBytes: totalBytes, fileCount: files.length };
  }

  if (provider === "s3") {
    const { client, bucket } = getS3Client();
    await runWithConcurrency(files, STORAGE_UPLOAD_CONCURRENCY, async (relPath) => {
      const body = await fs.readFile(path.join(outputDir, relPath));
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: `${artifactKey}/${relPath}`,
          Body: body,
          ContentType: getMimeType(relPath),
        })
      );
    });
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: `${artifactKey}/__qh_manifest.json`,
        Body: manifestBuffer,
        ContentType: "application/json",
      })
    );
    return { provider, artifactKey, sizeBytes: totalBytes, fileCount: files.length };
  }

  // Supabase Storage ("deployments" private bucket)
  const admin = createAdminClient();
  await runWithConcurrency(files, STORAGE_UPLOAD_CONCURRENCY, async (relPath) => {
    const body = await fs.readFile(path.join(outputDir, relPath));
    const { error } = await admin.storage
      .from("deployments")
      .upload(`${artifactKey}/${relPath}`, body, {
        contentType: getMimeType(relPath),
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed for ${relPath}: ${error.message}`);
    }
  });
  const { error: manifestErr } = await admin.storage
    .from("deployments")
    .upload(`${artifactKey}/__qh_manifest.json`, manifestBuffer, {
      contentType: "application/json",
      upsert: true,
    });
  if (manifestErr) {
    throw new Error(`Supabase Storage manifest upload failed: ${manifestErr.message}`);
  }

  return { provider, artifactKey, sizeBytes: totalBytes, fileCount: files.length };
}

export async function uploadArtifactMap(
  projectId: string,
  deploymentId: string,
  filesMap: Map<string, Uint8Array>,
  maxBytes = 52_428_800
): Promise<UploadArtifactResult> {
  const provider = resolveStorageProvider();
  const artifactKey = `${projectId}/${deploymentId}`;
  const entries = Array.from(filesMap.entries()).filter(
    ([relPath]) => !relPath.startsWith(".git/") && !relPath.startsWith("node_modules/")
  );

  if (entries.length === 0) {
    throw new Error("Static upload contains no deployable files.");
  }

  let totalBytes = 0;
  const manifest: Record<string, { size: number; contentType: string }> = {};

  for (const [relPath, data] of entries) {
    totalBytes += data.byteLength;
    if (totalBytes > maxBytes) {
      throw new Error(`Artifact size exceeds limit (${maxBytes} bytes).`);
    }
    manifest[relPath] = {
      size: data.byteLength,
      contentType: getMimeType(relPath),
    };
  }

  const manifestBuffer = Buffer.from(JSON.stringify({ files: manifest }, null, 2), "utf8");

  if (provider === "local") {
    const targetRoot = path.join(getLocalStorageRoot(), artifactKey);
    await fs.mkdir(targetRoot, { recursive: true });
    for (const [relPath, data] of entries) {
      const dest = path.join(targetRoot, relPath);
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, data);
    }
    await fs.writeFile(path.join(targetRoot, "__qh_manifest.json"), manifestBuffer);
    return { provider, artifactKey, sizeBytes: totalBytes, fileCount: entries.length };
  }

  if (provider === "s3") {
    const { client, bucket } = getS3Client();
    await runWithConcurrency(entries, STORAGE_UPLOAD_CONCURRENCY, async ([relPath, data]) => {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: `${artifactKey}/${relPath}`,
          Body: Buffer.from(data),
          ContentType: getMimeType(relPath),
        })
      );
    });
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: `${artifactKey}/__qh_manifest.json`,
        Body: manifestBuffer,
        ContentType: "application/json",
      })
    );
    return { provider, artifactKey, sizeBytes: totalBytes, fileCount: entries.length };
  }

  const admin = createAdminClient();
  await runWithConcurrency(entries, STORAGE_UPLOAD_CONCURRENCY, async ([relPath, data]) => {
    const { error } = await admin.storage
      .from("deployments")
      .upload(`${artifactKey}/${relPath}`, Buffer.from(data), {
        contentType: getMimeType(relPath),
        upsert: true,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed for ${relPath}: ${error.message}`);
    }
  });
  const { error: manifestErr } = await admin.storage
    .from("deployments")
    .upload(`${artifactKey}/__qh_manifest.json`, manifestBuffer, {
      contentType: "application/json",
      upsert: true,
    });
  if (manifestErr) {
    throw new Error(`Supabase Storage manifest upload failed: ${manifestErr.message}`);
  }

  return { provider, artifactKey, sizeBytes: totalBytes, fileCount: entries.length };
}

export async function uploadSourceArchive(
  projectId: string,
  uploadId: string,
  archiveBytes: Uint8Array
): Promise<{ provider: StorageProviderType; storageKey: string }> {
  const provider = resolveStorageProvider();
  const storageKey = `${projectId}/${uploadId}/source.zip`;

  if (provider === "local") {
    const dest = path.join(getLocalStorageRoot(), "_uploads", storageKey);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, archiveBytes);
    return { provider, storageKey };
  }

  if (provider === "s3") {
    const { client, bucket } = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: `_uploads/${storageKey}`,
        Body: Buffer.from(archiveBytes),
        ContentType: "application/zip",
      })
    );
    return { provider, storageKey };
  }

  const admin = createAdminClient();
  const { error } = await admin.storage
    .from("uploads")
    .upload(storageKey, Buffer.from(archiveBytes), {
      contentType: "application/zip",
      upsert: true,
    });

  if (error) {
    // Fall back to deployments bucket prefix if uploads bucket has not been created yet
    const { error: fallbackErr } = await admin.storage
      .from("deployments")
      .upload(`_uploads/${storageKey}`, Buffer.from(archiveBytes), {
        contentType: "application/zip",
        upsert: true,
      });
    if (fallbackErr) {
      throw new Error(`Supabase upload failed: ${error.message}`);
    }
  }

  return { provider, storageKey };
}

export async function downloadSourceArchive(
  provider: StorageProviderType,
  storageKey: string
): Promise<Uint8Array> {
  if (provider === "local") {
    const filePath = path.join(getLocalStorageRoot(), "_uploads", storageKey);
    const bytes = await fs.readFile(filePath);
    return new Uint8Array(bytes);
  }

  if (provider === "s3") {
    const { client, bucket } = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: `_uploads/${storageKey}`,
      })
    );
    if (!res.Body) {
      throw new Error("Source archive object body was empty.");
    }
    return await res.Body.transformToByteArray();
  }

  const admin = createAdminClient();
  const { data, error } = await admin.storage.from("uploads").download(storageKey);
  if (data && !error) {
    return new Uint8Array(await data.arrayBuffer());
  }

  const fallback = await admin.storage.from("deployments").download(`_uploads/${storageKey}`);
  if (fallback.data && !fallback.error) {
    return new Uint8Array(await fallback.data.arrayBuffer());
  }

  throw new Error(error?.message || fallback.error?.message || "Source archive not found in storage.");
}

async function readSingleAsset(
  provider: StorageProviderType,
  artifactKey: string,
  cleanRelPath: string
): Promise<{ bytes: Uint8Array; contentType: string; resolvedPath: string } | null> {
  if (provider === "local") {
    const root = path.resolve(getLocalStorageRoot(), artifactKey);
    const candidate = path.resolve(root, cleanRelPath);
    if (!candidate.startsWith(root + path.sep) && candidate !== root) {
      return null;
    }
    try {
      const data = await fs.readFile(candidate);
      return {
        bytes: new Uint8Array(data),
        contentType: getMimeType(cleanRelPath),
        resolvedPath: cleanRelPath,
      };
    } catch {
      return null;
    }
  }

  if (provider === "s3") {
    const { client, bucket } = getS3Client();
    try {
      const res = await client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: `${artifactKey}/${cleanRelPath}`,
        })
      );
      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return {
        bytes,
        contentType: res.ContentType || getMimeType(cleanRelPath),
        resolvedPath: cleanRelPath,
      };
    } catch {
      return null;
    }
  }

  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from("deployments")
    .download(`${artifactKey}/${cleanRelPath}`);

  if (error || !data) return null;
  const buf = new Uint8Array(await data.arrayBuffer());
  return { bytes: buf, contentType: getMimeType(cleanRelPath), resolvedPath: cleanRelPath };
}

export async function readArtifactAsset(
  provider: StorageProviderType,
  artifactKey: string,
  relativePath?: string | string[]
): Promise<{ bytes: Uint8Array; contentType: string; resolvedPath: string } | null> {
  const joined = Array.isArray(relativePath) ? relativePath.join("/") : relativePath || "index.html";
  const cleanRel = joined
    .replace(/^\/+/, "")
    .replace(/\.\./g, "");
  const normalizedRel = cleanRel === "" ? "index.html" : cleanRel;

  const direct = await readSingleAsset(provider, artifactKey, normalizedRel);
  if (direct) return direct;

  if (!path.extname(normalizedRel)) {
    const dirIndex = await readSingleAsset(
      provider,
      artifactKey,
      `${normalizedRel.replace(/\/+$/, "")}/index.html`
    );
    if (dirIndex) return dirIndex;

    // Static SPA fallback (Vite/React Router)
    if (normalizedRel !== "index.html") {
      return await readSingleAsset(provider, artifactKey, "index.html");
    }
  }

  return null;
}

export async function readArtifactBundleFiles(
  provider: StorageProviderType,
  artifactKey: string
): Promise<Array<{ path: string; bytes: Uint8Array; contentType: string }>> {
  const manifestObj = await readSingleAsset(provider, artifactKey, "__qh_manifest.json");
  if (!manifestObj) {
    throw new Error(`Artifact manifest (__qh_manifest.json) not found for "${artifactKey}".`);
  }

  const parsed = JSON.parse(Buffer.from(manifestObj.bytes).toString("utf8")) as {
    files?: Record<string, { size: number; contentType: string }>;
  };

  const fileKeys = Object.keys(parsed.files ?? {});
  const results: Array<{ path: string; bytes: Uint8Array; contentType: string }> = [];

  for (const relPath of fileKeys) {
    const asset = await readSingleAsset(provider, artifactKey, relPath);
    if (asset) {
      results.push({
        path: relPath,
        bytes: asset.bytes,
        contentType: asset.contentType,
      });
    }
  }

  return results;
}
