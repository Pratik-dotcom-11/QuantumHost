"use client";

import React, { useRef, useState } from "react";
import { zipSync } from "fflate";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderOpen,
  FolderUp,
  Loader2,
  ShieldAlert,
  UploadCloud,
  XCircle,
} from "lucide-react";
import type { ProjectValidationResult } from "@/lib/validation/project-validator";
import { cn, formatBytes } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export interface UploadedArchiveResponse {
  upload: {
    id: string;
    project_id: string;
    source_type: "zip" | "folder";
    original_filename: string;
    archive_size_bytes: number;
    file_count: number;
    detected_framework: string;
    upload_kind: "pre_built_static" | "source_code" | "invalid";
    created_at: string;
  };
  project?: {
    id: string;
    name: string;
    slug: string;
    framework: string;
    install_command: string;
    build_command: string;
    output_directory: string;
  } | null;
  validation: ProjectValidationResult;
}

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MiB
const DIRECT_MULTIPART_THRESHOLD_BYTES = Math.floor(2.5 * 1024 * 1024); // Fast 1-step upload below serverless limit
const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".turbo", ".cache"]);
const SKIP_FILES = new Set([".ds_store", "thumbs.db"]);

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (success: (f: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      error?: (err: unknown) => void
    ) => void;
  };
}

interface PresignResponse {
  mode: "supabase_signed_url" | "multipart";
  storageProvider?: "supabase" | "local" | "s3";
  bucket?: "uploads" | "deployments";
  uploadId?: string;
  storageKey?: string;
  signedUrl?: string;
  token?: string;
  error?: string;
}

async function readDirectoryEntries(
  entry: FileSystemEntryLike,
  prefix = "",
  onScanCount?: (count: number) => void,
  counter = { n: 0 }
): Promise<Array<{ path: string; file: File }>> {
  const results: Array<{ path: string; file: File }> = [];

  if (entry.isFile && entry.file) {
    if (SKIP_FILES.has(entry.name.toLowerCase())) return results;
    const file = await new Promise<File>((resolve, reject) => {
      entry.file!(resolve, reject);
    });
    results.push({ path: prefix ? `${prefix}/${entry.name}` : entry.name, file });
    counter.n += 1;
    if (onScanCount && counter.n % 20 === 0) {
      onScanCount(counter.n);
    }
    return results;
  }

  if (entry.isDirectory && entry.createReader) {
    if (SKIP_DIRS.has(entry.name)) return results;
    const reader = entry.createReader();
    const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;

    while (true) {
      const batch = await new Promise<FileSystemEntryLike[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (!batch.length) break;
      for (const child of batch) {
        const sub = await readDirectoryEntries(child, nextPrefix, onScanCount, counter);
        results.push(...sub);
      }
    }
  }

  return results;
}

function stripRootWrapperFromRelativePaths(
  items: Array<{ path: string; file: File }>
): Array<{ path: string; file: File }> {
  const firstSegments = new Set<string>();
  let allHaveSlash = items.length > 0;
  for (const item of items) {
    const idx = item.path.indexOf("/");
    if (idx <= 0) {
      allHaveSlash = false;
      break;
    }
    firstSegments.add(item.path.slice(0, idx));
    if (firstSegments.size > 1) {
      allHaveSlash = false;
      break;
    }
  }
  if (!allHaveSlash || firstSegments.size !== 1) return items;
  const root = Array.from(firstSegments)[0]!;
  return items.map((item) => ({ path: item.path.slice(root.length + 1), file: item.file }));
}

function yieldToBrowser(ms = 0): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function parseSafeJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function DragDropDeployZone({
  projectId,
  projectName,
  onUploaded,
  compact = false,
}: {
  projectId?: string;
  projectName?: string;
  onUploaded: (res: UploadedArchiveResponse) => void;
  compact?: boolean;
}) {
  const reduced = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);
  const cancelledRef = useRef(false);

  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<"idle" | "packaging" | "uploading" | "validated" | "error">(
    "idle"
  );
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ProjectValidationResult | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  function cancelUpload() {
    cancelledRef.current = true;
    if (activeXhrRef.current) {
      activeXhrRef.current.abort();
      activeXhrRef.current = null;
    }
    setStage("idle");
    setProgressPct(0);
    setStatusText("Upload cancelled.");
  }

  function applyUploadSuccess(displayName: string, json: UploadedArchiveResponse) {
    setProgressPct(100);
    setStage("validated");
    setValidationResult(json.validation);
    setStatusText(`Uploaded & validated "${displayName}" (${json.upload.file_count} files).`);
    onUploaded(json);
  }

  function sendXhr(params: {
    method: "POST" | "PUT";
    url: string;
    body: FormData;
    headers?: Record<string, string>;
    startPct: number;
    endPct: number;
    onProgressBytes?: (loaded: number, total: number) => void;
  }): Promise<{ status: number; responseText: string; aborted: boolean }> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      activeXhrRef.current = xhr;

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const ratio = Math.min(1, Math.max(0, evt.loaded / evt.total));
          const mapped = Math.round(params.startPct + ratio * (params.endPct - params.startPct));
          setProgressPct(Math.min(params.endPct, mapped));
          params.onProgressBytes?.(evt.loaded, evt.total);
        }
      };

      xhr.onload = () => {
        activeXhrRef.current = null;
        resolve({ status: xhr.status, responseText: xhr.responseText, aborted: false });
      };

      xhr.onerror = () => {
        activeXhrRef.current = null;
        reject(new Error("Network error while uploading project archive."));
      };

      xhr.onabort = () => {
        activeXhrRef.current = null;
        resolve({ status: 0, responseText: "", aborted: true });
      };

      xhr.open(params.method, params.url);
      if (params.headers) {
        for (const [key, val] of Object.entries(params.headers)) {
          xhr.setRequestHeader(key, val);
        }
      }
      xhr.send(params.body);
    });
  }

  async function uploadArchiveFile(
    zipFile: File,
    sourceType: "zip" | "folder",
    displayName: string,
    basePct = 0
  ) {
    cancelledRef.current = false;
    setErrorText(null);
    setValidationResult(null);
    setStage("uploading");
    setUploadedFileName(displayName);

    if (zipFile.size === 0) {
      setStage("error");
      setProgressPct(0);
      setErrorText("Selected archive is empty (0 bytes).");
      return;
    }

    if (zipFile.size > MAX_UPLOAD_BYTES) {
      setStage("error");
      setProgressPct(0);
      setErrorText(
        `Archive "${displayName}" is ${formatBytes(zipFile.size)}, which exceeds the 50 MiB upload limit. Exclude node_modules or large media assets before uploading.`
      );
      return;
    }

    const startPct = Math.max(5, basePct);
    setProgressPct(startPct);
    setStatusText(`Preparing upload for "${displayName}" (${formatBytes(zipFile.size)})...`);

    try {
      // Fast single-round-trip path for small archives (<= 2.5 MiB), avoiding presign + double storage download
      if (zipFile.size <= DIRECT_MULTIPART_THRESHOLD_BYTES) {
        const directForm = new FormData();
        directForm.append("file", zipFile);
        directForm.append("sourceType", sourceType);
        if (projectId) directForm.append("projectId", projectId);
        if (projectName?.trim()) directForm.append("projectName", projectName.trim());

        setStatusText(`Uploading "${displayName}" (${formatBytes(zipFile.size)})...`);
        const directRes = await sendXhr({
          method: "POST",
          url: "/api/uploads",
          body: directForm,
          startPct,
          endPct: 92,
          onProgressBytes: (loaded, total) => {
            if (loaded >= total) {
              setStatusText(`Validating "${displayName}"...`);
            } else {
              setStatusText(
                `Uploading "${displayName}" (${formatBytes(loaded)} / ${formatBytes(total)})...`
              );
            }
          },
        });

        if (directRes.aborted || cancelledRef.current) return;

        const directJson = parseSafeJson<
          { error?: string; validation?: ProjectValidationResult } & Partial<UploadedArchiveResponse>
        >(directRes.responseText);

        if (
          directRes.status >= 200 &&
          directRes.status < 300 &&
          directJson?.upload &&
          directJson.validation
        ) {
          applyUploadSuccess(displayName, directJson as UploadedArchiveResponse);
          return;
        }

        // Fall through to presigned direct-to-storage flow only if gateway rejected size (413)
        if (directRes.status !== 413) {
          setStage("error");
          setProgressPct(0);
          if (directJson?.validation) {
            setValidationResult(directJson.validation);
          }
          setErrorText(directJson?.error || `Upload failed with HTTP ${directRes.status}.`);
          return;
        }
      }

      // 1. Request upload mode (Supabase signed URL for serverless >2.5 MiB up to 50 MiB, or multipart fallback)
      const presignRes = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: zipFile.name || `${displayName}.zip`,
          sizeBytes: zipFile.size,
          sourceType,
          projectId: projectId || null,
        }),
      });

      const presignJson = (await presignRes.json().catch(() => ({}))) as PresignResponse;
      if (!presignRes.ok) {
        setStage("error");
        setProgressPct(0);
        setErrorText(presignJson.error || `Failed to initialize upload (HTTP ${presignRes.status}).`);
        return;
      }

      if (cancelledRef.current) return;

      // 2A. Direct-to-Supabase Storage signed upload URL (supports up to 50 MiB cleanly on Vercel)
      if (
        presignJson.mode === "supabase_signed_url" &&
        presignJson.signedUrl &&
        presignJson.uploadId &&
        presignJson.storageKey
      ) {
        const storageForm = new FormData();
        storageForm.append("cacheControl", "3600");
        storageForm.append("", zipFile);

        setStatusText(`Uploading "${displayName}" (0 / ${formatBytes(zipFile.size)})...`);
        const uploadResult = await sendXhr({
          method: "PUT",
          url: presignJson.signedUrl,
          body: storageForm,
          headers: { "x-upsert": "true" },
          startPct,
          endPct: 86,
          onProgressBytes: (loaded, total) => {
            setStatusText(
              `Uploading "${displayName}" (${formatBytes(loaded)} / ${formatBytes(total)})...`
            );
          },
        });

        if (uploadResult.aborted || cancelledRef.current) return;

        if (uploadResult.status < 200 || uploadResult.status >= 300) {
          const storageErr = parseSafeJson<{ message?: string; error?: string }>(
            uploadResult.responseText
          );
          setStage("error");
          setProgressPct(0);
          setErrorText(
            storageErr?.message ||
              storageErr?.error ||
              `Storage upload failed with HTTP ${uploadResult.status}.`
          );
          return;
        }

        // 3. Finalize & validate uploaded archive on the server
        setProgressPct(90);
        setStatusText(`Extracting & validating "${displayName}"...`);

        const completeRes = await fetch("/api/uploads/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uploadId: presignJson.uploadId,
            bucket: presignJson.bucket || "uploads",
            storageKey: presignJson.storageKey,
            originalFilename: displayName,
            sourceType,
            projectId: projectId || null,
            projectName: projectName?.trim() || null,
          }),
        });

        const completeJson = (await completeRes.json().catch(() => ({}))) as {
          error?: string;
          validation?: ProjectValidationResult;
        } & Partial<UploadedArchiveResponse>;

        if (completeRes.ok && completeJson.upload && completeJson.validation) {
          applyUploadSuccess(displayName, completeJson as UploadedArchiveResponse);
          return;
        }

        setStage("error");
        setProgressPct(0);
        if (completeJson.validation) setValidationResult(completeJson.validation);
        setErrorText(
          completeJson.error || `Archive validation failed with HTTP ${completeRes.status}.`
        );
        return;
      }

      // 2B. Direct multipart upload fallback (local dev / S3 / small archives)
      const formData = new FormData();
      formData.append("file", zipFile);
      formData.append("sourceType", sourceType);
      if (projectId) formData.append("projectId", projectId);
      if (projectName?.trim()) formData.append("projectName", projectName.trim());

      setStatusText(`Uploading "${displayName}" (${formatBytes(zipFile.size)})...`);
      const multipartResult = await sendXhr({
        method: "POST",
        url: "/api/uploads",
        body: formData,
        startPct,
        endPct: 92,
        onProgressBytes: (loaded, total) => {
          if (loaded >= total) {
            setStatusText(`Validating "${displayName}"...`);
          } else {
            setStatusText(
              `Uploading "${displayName}" (${formatBytes(loaded)} / ${formatBytes(total)})...`
            );
          }
        },
      });

      if (multipartResult.aborted || cancelledRef.current) return;

      const json = parseSafeJson<
        { error?: string; validation?: ProjectValidationResult } & Partial<UploadedArchiveResponse>
      >(multipartResult.responseText);

      if (
        multipartResult.status >= 200 &&
        multipartResult.status < 300 &&
        json?.upload &&
        json.validation
      ) {
        applyUploadSuccess(displayName, json as UploadedArchiveResponse);
        return;
      }

      setStage("error");
      setProgressPct(0);
      if (json?.validation) {
        setValidationResult(json.validation);
      }
      if (multipartResult.status === 413 && !json?.error) {
        setErrorText(
          "Upload exceeded the serverless gateway payload limit (HTTP 413). Configure Supabase Storage service credentials or reduce archive size."
        );
      } else {
        setErrorText(json?.error || `Upload failed with HTTP ${multipartResult.status}.`);
      }
    } catch (err) {
      if (cancelledRef.current) return;
      setStage("error");
      setProgressPct(0);
      setErrorText(err instanceof Error ? err.message : "Network error while uploading project archive.");
    }
  }

  async function packageAndUploadFiles(
    items: Array<{ path: string; file: File }>,
    label: string,
    sourceType: "zip" | "folder" = "folder"
  ) {
    cancelledRef.current = false;
    const cleaned = stripRootWrapperFromRelativePaths(
      items.filter((item) => {
        const lower = item.path.toLowerCase();
        const parts = lower.split("/");
        if (parts.some((seg) => SKIP_DIRS.has(seg))) return false;
        if (SKIP_FILES.has(parts[parts.length - 1] ?? "")) return false;
        return true;
      })
    );

    if (cleaned.length === 0) {
      setStage("error");
      setProgressPct(0);
      setErrorText("Selected folder or files contain no deployable frontend assets.");
      return;
    }

    setStage("packaging");
    setErrorText(null);
    setValidationResult(null);
    setProgressPct(5);
    setStatusText(`Reading ${cleaned.length} file${cleaned.length === 1 ? "" : "s"} from "${label}"...`);
    await yieldToBrowser(16);

    try {
      const zipInput: Record<string, Uint8Array> = {};
      let processedBytes = 0;
      const READ_BATCH_SIZE = 20;

      for (let start = 0; start < cleaned.length; start += READ_BATCH_SIZE) {
        if (cancelledRef.current) return;
        const batch = cleaned.slice(start, start + READ_BATCH_SIZE);
        const buffers = await Promise.all(
          batch.map(async (item) => ({
            path: item.path,
            buf: new Uint8Array(await item.file.arrayBuffer()),
          }))
        );
        for (const entry of buffers) {
          processedBytes += entry.buf.byteLength;
          zipInput[entry.path] = entry.buf;
        }

        const doneCount = Math.min(cleaned.length, start + batch.length);
        const readPct = 5 + Math.round((doneCount / cleaned.length) * 28);
        setProgressPct(readPct);
        setStatusText(
          `Packaging ${doneCount}/${cleaned.length} files (${formatBytes(processedBytes)})...`
        );
      }

      // If a single custom HTML file (e.g. landing.html) was dropped/selected without index.html,
      // preserve it AND include index.html so the live edge route `/` resolves immediately.
      const paths = Object.keys(zipInput);
      const hasIndex = paths.some((p) => p.toLowerCase() === "index.html");
      if (!hasIndex) {
        const rootHtmls = paths.filter((p) => !p.includes("/") && /\.html?$/i.test(p));
        if (rootHtmls.length === 1) {
          zipInput["index.html"] = zipInput[rootHtmls[0]!]!;
        }
      }

      if (cancelledRef.current) return;
      setProgressPct(35);
      setStatusText(`Compressing ${cleaned.length} files into archive...`);
      await yieldToBrowser(0);

      const compressed = zipSync(zipInput, { level: 1 });
      const blob = new Blob([Uint8Array.from(compressed)], { type: "application/zip" });
      const archiveName = label.toLowerCase().endsWith(".zip")
        ? label
        : `${label.replace(/\.(html?)$/i, "") || "site"}.zip`;
      const zipFile = new File([blob], archiveName, { type: "application/zip" });

      await uploadArchiveFile(zipFile, sourceType, label || archiveName, 40);
    } catch (err) {
      if (cancelledRef.current) return;
      setStage("error");
      setProgressPct(0);
      setErrorText(err instanceof Error ? err.message : "Failed to package files for upload.");
    }
  }

  async function processSelectedFiles(rawFiles: File[], fallbackLabel = "static-site") {
    if (rawFiles.length === 0) return;

    if (rawFiles.length === 1 && rawFiles[0]!.name.toLowerCase().endsWith(".zip")) {
      await uploadArchiveFile(rawFiles[0]!, "zip", rawFiles[0]!.name, 5);
      return;
    }

    const firstFile = rawFiles[0]!;
    const htmlCandidate = rawFiles.find((f) => /\.html?$/i.test(f.name));
    const derivedLabel =
      rawFiles.length === 1
        ? firstFile.name
        : htmlCandidate
        ? htmlCandidate.name.replace(/\.html?$/i, "") || fallbackLabel
        : fallbackLabel;

    const items = rawFiles.map((f) => ({
      path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      file: f,
    }));
    await packageAndUploadFiles(items, derivedLabel, "folder");
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const dataItems = Array.from(e.dataTransfer.items ?? []);
    const entries = dataItems
      .map((item) =>
        (item as unknown as { webkitGetAsEntry?: () => FileSystemEntryLike | null }).webkitGetAsEntry?.()
      )
      .filter((entry): entry is FileSystemEntryLike => Boolean(entry));

    const rawFiles = Array.from(e.dataTransfer.files ?? []);
    if (
      rawFiles.length === 1 &&
      rawFiles[0]!.name.toLowerCase().endsWith(".zip") &&
      !entries[0]?.isDirectory
    ) {
      await uploadArchiveFile(rawFiles[0]!, "zip", rawFiles[0]!.name, 5);
      return;
    }

    if (entries.length > 0 && entries.some((entry) => entry.isDirectory)) {
      cancelledRef.current = false;
      setErrorText(null);
      setValidationResult(null);
      setStage("packaging");
      setProgressPct(3);
      const rootName = entries.length === 1 ? entries[0]!.name : "dropped-folder";
      setStatusText(`Scanning folder "${rootName}"...`);
      await yieldToBrowser(16);

      try {
        const collected: Array<{ path: string; file: File }> = [];
        for (const entry of entries) {
          collected.push(
            ...(await readDirectoryEntries(entry, "", (count) => {
              setStatusText(`Scanning "${rootName}" (${count} files found)...`);
            }))
          );
        }
        await packageAndUploadFiles(collected, rootName, "folder");
      } catch (err) {
        setStage("error");
        setProgressPct(0);
        setErrorText(
          err instanceof Error
            ? err.message
            : "Could not read dropped folder. Try Select Folder or a .zip archive."
        );
      }
      return;
    }

    if (rawFiles.length > 0) {
      await processSelectedFiles(rawFiles, "dropped-files");
      return;
    }

    setStage("error");
    setProgressPct(0);
    setErrorText("Could not read dropped items. Try uploading a .zip archive or HTML file instead.");
  }

  async function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fileList.length === 0) return;
    await processSelectedFiles(fileList, "selected-files");
  }

  async function handleFolderInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fileList.length === 0) return;

    const firstRel = (fileList[0] as File & { webkitRelativePath?: string }).webkitRelativePath || "";
    const folderLabel = firstRel.split("/")[0] || "project-folder";
    const items = fileList.map((f) => ({
      path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
      file: f,
    }));
    await packageAndUploadFiles(items, folderLabel, "folder");
  }

  return (
    <div className="space-y-4">
      <motion.div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        animate={
          !reduced
            ? {
                scale: isDragging ? 1.01 : 1,
                borderColor: isDragging ? "rgba(244, 186, 74, 0.85)" : undefined,
              }
            : undefined
        }
        transition={{ duration: 0.16 }}
        className={cn(
          "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition-colors",
          compact ? "px-5 py-8" : "px-6 py-12 sm:py-14",
          isDragging
            ? "border-[#f4ba4a] bg-[#2a1d0e]/50 shadow-[0_0_40px_rgba(244,186,74,0.16)]"
            : stage === "validated"
            ? "border-emerald-500/45 bg-emerald-500/5"
            : stage === "error"
            ? "border-rose-500/45 bg-rose-500/5"
            : "border-[#322920] bg-[#0e0c0a] hover:border-[#d49b4b]/55"
        )}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".zip,application/zip,.html,.htm,text/html,.css,.js,.svg,.png,.jpg,.jpeg,.webp,.json"
          onChange={handleFileInputChange}
          className="hidden"
          aria-label="Upload ZIP archive or HTML files"
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          webkitdirectory=""
          onChange={handleFolderInputChange}
          className="hidden"
          aria-label="Upload project folder"
        />

        <div
          className={cn(
            "mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors",
            isDragging
              ? "border-[#f4ba4a] bg-[#f4ba4a]/20 text-[#f4ba4a]"
              : stage === "validated"
              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
              : "border-[#2a231b] bg-[#16120e] text-[#f4ba4a]"
          )}
        >
          {stage === "packaging" || stage === "uploading" ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : stage === "validated" ? (
            <CheckCircle2 className="h-6 w-6" />
          ) : (
            <UploadCloud className="h-6 w-6" />
          )}
        </div>

        <h3 className="font-display text-base font-medium text-[#f7f3ec] sm:text-lg">
          {isDragging
            ? "Drop folder, HTML file, or ZIP archive to deploy"
            : stage === "validated" && uploadedFileName
            ? `Ready: ${uploadedFileName}`
            : "Drag and drop your frontend folder, HTML file, or ZIP archive"}
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9a9084]">
          Supports static HTML/CSS/JS files &amp; bundles (instant deploy) as well as Vite and React
          builds (up to 50 MiB, automatically excluding <code className="text-[#d7cfc3]">node_modules</code>).
        </p>

        {stage === "packaging" || stage === "uploading" ? (
          <div className="mt-5 w-full max-w-sm space-y-2">
            <div className="flex items-center justify-between text-xs text-[#d7cfc3]">
              <span className="truncate pr-2">{statusText}</span>
              <span className="shrink-0 font-mono text-[#f4ba4a]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#221c16]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#d49b4b] to-[#f4ba4a] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={cancelUpload}
              className="mt-1 text-xs text-rose-300 hover:text-rose-200"
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel Upload
            </Button>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              type="button"
              size="sm"
              onClick={() => folderInputRef.current?.click()}
            >
              <FolderUp className="h-4 w-4" />
              Select Folder
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileArchive className="h-4 w-4" />
              Browse ZIP / HTML
            </Button>
          </div>
        )}

        <p className="mt-4 text-[11px] text-[#7c7369]">
          Drop a folder, a <code className="text-[#9a9084]">.zip</code> archive, or{" "}
          <code className="text-[#9a9084]">index.html</code> (plus CSS/JS assets) above.
        </p>
      </motion.div>

      {errorText ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <div className="space-y-1">
            <p className="font-medium text-rose-100">{errorText}</p>
            {validationResult?.errors.slice(1).map((err) => (
              <p key={err} className="text-rose-200/85">
                • {err}
              </p>
            ))}
          </div>
        </div>
      ) : null}

      {validationResult && validationResult.valid ? (
        <div className="space-y-3 rounded-xl border border-[#2a231b] bg-[#120f0c] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium text-[#f7f3ec]">
              <FolderOpen className="h-4 w-4 text-[#f4ba4a]" />
              <span>Project Inspection</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={validationResult.uploadKind === "pre_built_static" ? "success" : "default"}>
                {validationResult.uploadKind === "pre_built_static"
                  ? "Pre-built Static Site"
                  : "Source Code Build"}
              </Badge>
              <Badge variant="secondary">{validationResult.detectedFramework}</Badge>
              {validationResult.detectedFiles.lockfile ? (
                <Badge variant="secondary">{validationResult.detectedFiles.lockfile}</Badge>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] text-[#9a9084] sm:grid-cols-4">
            <div className="rounded-lg border border-[#221c16] bg-[#0b0907] px-2.5 py-1.5">
              entry html:{" "}
              <strong className={validationResult.detectedFiles.hasIndexHtml ? "text-emerald-400" : "text-[#d7cfc3]"}>
                {validationResult.detectedFiles.entryHtmlPath || (validationResult.detectedFiles.hasIndexHtml ? "Found" : "None")}
              </strong>
            </div>
            <div className="rounded-lg border border-[#221c16] bg-[#0b0907] px-2.5 py-1.5">
              package.json:{" "}
              <strong className={validationResult.detectedFiles.hasPackageJson ? "text-emerald-400" : "text-[#d7cfc3]"}>
                {validationResult.detectedFiles.hasPackageJson ? "Found" : "None"}
              </strong>
            </div>
            <div className="rounded-lg border border-[#221c16] bg-[#0b0907] px-2.5 py-1.5">
              src/:{" "}
              <strong className={validationResult.detectedFiles.hasSrcDir ? "text-[#f4ba4a]" : "text-[#d7cfc3]"}>
                {validationResult.detectedFiles.hasSrcDir ? "Yes" : "No"}
              </strong>
            </div>
            <div className="rounded-lg border border-[#221c16] bg-[#0b0907] px-2.5 py-1.5">
              public/:{" "}
              <strong className={validationResult.detectedFiles.hasPublicDir ? "text-[#f4ba4a]" : "text-[#d7cfc3]"}>
                {validationResult.detectedFiles.hasPublicDir ? "Yes" : "No"}
              </strong>
            </div>
          </div>

          {validationResult.warnings.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
              <div className="flex items-center gap-1.5 font-medium text-amber-100">
                <ShieldAlert className="h-3.5 w-3.5 text-[#f4ba4a]" />
                <span>Deploy Intelligence Warnings</span>
              </div>
              {validationResult.warnings.slice(0, 4).map((w) => (
                <p key={w}>• {w}</p>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
