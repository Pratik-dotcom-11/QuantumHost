import fs from "node:fs/promises";
import path from "node:path";
import { unzipSync, zipSync } from "fflate";

export const MAX_UPLOAD_ARCHIVE_BYTES = 50 * 1024 * 1024; // 50 MiB
export const MAX_EXTRACTED_BYTES = 100 * 1024 * 1024; // 100 MiB
export const MAX_ARCHIVE_FILES = 5000;

export interface ExtractedArchive {
  files: Map<string, Uint8Array>;
  totalBytes: number;
  fileCount: number;
  strippedWrapperDir: string | null;
}

const IGNORED_PATH_SEGMENTS = new Set(["__MACOSX", ".git", "node_modules"]);
const IGNORED_FILENAMES = new Set([".DS_Store", "Thumbs.db"]);

export function hasZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 4) return false;
  // Standard PK\x03\x04 or empty archive PK\x05\x06
  return (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  );
}

export function sanitizeArchiveEntryPath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, "/").trim();
  if (!normalized || normalized.endsWith("/")) return null;
  if (normalized.includes("\0") || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Unsafe archive entry path rejected: "${rawPath}"`);
  }

  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  for (const seg of segments) {
    if (seg === "." || seg === "..") {
      throw new Error(`Path traversal sequence rejected in archive: "${rawPath}"`);
    }
  }

  if (segments.some((seg) => IGNORED_PATH_SEGMENTS.has(seg))) {
    return null;
  }

  const baseName = segments[segments.length - 1] ?? "";
  if (IGNORED_FILENAMES.has(baseName)) {
    return null;
  }

  return segments.join("/");
}

/**
 * Strips a single common root folder when users zip a folder container
 * (e.g. `my-site/index.html` -> `index.html`) unless root files already exist.
 */
function stripSingleTopLevelFolder(entries: Array<[string, Uint8Array]>): {
  normalized: Array<[string, Uint8Array]>;
  strippedWrapperDir: string | null;
} {
  if (entries.length === 0) return { normalized: entries, strippedWrapperDir: null };

  const firstSlashSet = new Set<string>();
  let allNested = true;

  for (const [entryPath] of entries) {
    const slashIdx = entryPath.indexOf("/");
    if (slashIdx <= 0) {
      allNested = false;
      break;
    }
    firstSlashSet.add(entryPath.slice(0, slashIdx));
    if (firstSlashSet.size > 1) {
      allNested = false;
      break;
    }
  }

  if (!allNested || firstSlashSet.size !== 1) {
    return { normalized: entries, strippedWrapperDir: null };
  }

  const wrapper = Array.from(firstSlashSet)[0]!;
  return {
    normalized: entries.map(([p, data]) => [p.slice(wrapper.length + 1), data]),
    strippedWrapperDir: wrapper,
  };
}

export function extractZipBufferToMap(
  zipBytes: Uint8Array,
  limits: {
    maxArchiveBytes?: number;
    maxExtractedBytes?: number;
    maxFiles?: number;
  } = {}
): ExtractedArchive {
  const maxArchiveBytes = limits.maxArchiveBytes ?? MAX_UPLOAD_ARCHIVE_BYTES;
  const maxExtractedBytes = limits.maxExtractedBytes ?? MAX_EXTRACTED_BYTES;
  const maxFiles = limits.maxFiles ?? MAX_ARCHIVE_FILES;

  if (zipBytes.byteLength === 0) {
    throw new Error("Uploaded archive is empty.");
  }
  if (zipBytes.byteLength > maxArchiveBytes) {
    throw new Error(
      `Uploaded archive exceeds ${(maxArchiveBytes / (1024 * 1024)).toFixed(0)} MiB limit.`
    );
  }
  if (!hasZipMagicBytes(zipBytes)) {
    throw new Error("Invalid ZIP archive: file does not have a valid ZIP header.");
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(zipBytes);
  } catch (err) {
    throw new Error(
      `Corrupt or unreadable ZIP archive: ${err instanceof Error ? err.message : "unzip failed"}`
    );
  }

  const sanitizedPairs: Array<[string, Uint8Array]> = [];
  let totalBytes = 0;

  for (const [rawPath, content] of Object.entries(unzipped)) {
    const safePath = sanitizeArchiveEntryPath(rawPath);
    if (!safePath) continue;

    if (sanitizedPairs.length >= maxFiles) {
      throw new Error(`Archive exceeds maximum file limit (${maxFiles} files).`);
    }

    totalBytes += content.byteLength;
    if (totalBytes > maxExtractedBytes) {
      throw new Error(
        `Extracted project exceeds ${(maxExtractedBytes / (1024 * 1024)).toFixed(0)} MiB limit.`
      );
    }

    sanitizedPairs.push([safePath, content]);
  }

  if (sanitizedPairs.length === 0) {
    throw new Error("Archive contains no deployable files.");
  }

  const { normalized, strippedWrapperDir } = stripSingleTopLevelFolder(sanitizedPairs);
  const files = new Map<string, Uint8Array>(normalized);

  return {
    files,
    totalBytes,
    fileCount: files.size,
    strippedWrapperDir,
  };
}

export async function extractZipBufferToDirectory(
  zipBytes: Uint8Array,
  destDir: string
): Promise<ExtractedArchive> {
  const extracted = extractZipBufferToMap(zipBytes);
  const absRoot = path.resolve(destDir);
  await fs.mkdir(absRoot, { recursive: true });

  for (const [relPath, bytes] of extracted.files.entries()) {
    const targetPath = path.resolve(absRoot, relPath);
    if (targetPath !== absRoot && !targetPath.startsWith(absRoot + path.sep)) {
      throw new Error(`Blocked path escape while writing "${relPath}".`);
    }
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, bytes);
  }

  return extracted;
}

export function buildZipBufferFromMap(filesMap: Map<string, Uint8Array>): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  for (const [relPath, data] of filesMap.entries()) {
    const safePath = sanitizeArchiveEntryPath(relPath);
    if (safePath) {
      input[safePath] = data;
    }
  }
  return zipSync(input, { level: 6 });
}
