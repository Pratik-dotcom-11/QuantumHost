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

const SKIP_DIRS = new Set(["node_modules", ".git", ".next", ".turbo", ".cache"]);
const SKIP_FILES = new Set([".ds_store", "thumbs.db"]);

interface FileSystemEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (success: (f: File) => void, error?: (err: unknown) => void) => void;
  createReader?: () => {
    readEntries: (success: (entries: FileSystemEntryLike[]) => void, error?: (err: unknown) => void) => void;
  };
}

async function readDirectoryEntries(entry: FileSystemEntryLike, prefix = ""): Promise<Array<{ path: string; file: File }>> {
  const results: Array<{ path: string; file: File }> = [];

  if (entry.isFile && entry.file) {
    if (SKIP_FILES.has(entry.name.toLowerCase())) return results;
    const file = await new Promise<File>((resolve, reject) => {
      entry.file!(resolve, reject);
    });
    results.push({ path: prefix ? `${prefix}/${entry.name}` : entry.name, file });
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
        const sub = await readDirectoryEntries(child, nextPrefix);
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
  const zipInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const activeXhrRef = useRef<XMLHttpRequest | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [stage, setStage] = useState<"idle" | "packaging" | "uploading" | "validated" | "error">("idle");
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ProjectValidationResult | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  function cancelUpload() {
    if (activeXhrRef.current) {
      activeXhrRef.current.abort();
      activeXhrRef.current = null;
    }
    setStage("idle");
    setProgressPct(0);
    setStatusText("Upload cancelled.");
  }

  async function uploadArchiveFile(zipFile: File, sourceType: "zip" | "folder", displayName: string) {
    setErrorText(null);
    setValidationResult(null);
    setStage("uploading");
    setProgressPct(0);
    setUploadedFileName(displayName);
    setStatusText(`Uploading "${displayName}" (${formatBytes(zipFile.size)})...`);

    const formData = new FormData();
    formData.append("file", zipFile);
    formData.append("sourceType", sourceType);
    if (projectId) formData.append("projectId", projectId);
    if (projectName?.trim()) formData.append("projectName", projectName.trim());

    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      activeXhrRef.current = xhr;

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
          setProgressPct(pct);
        }
      };

      xhr.onload = () => {
        activeXhrRef.current = null;
        let json: { error?: string; validation?: ProjectValidationResult } & Partial<UploadedArchiveResponse> = {};
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = {};
        }

        if (xhr.status >= 200 && xhr.status < 300 && json.upload && json.validation) {
          setProgressPct(100);
          setStage("validated");
          setValidationResult(json.validation);
          setStatusText(
            `Uploaded & validated "${displayName}" (${json.upload.file_count} files).`
          );
          onUploaded(json as UploadedArchiveResponse);
          resolve();
          return;
        }

        setStage("error");
        setProgressPct(0);
        if (json.validation) {
          setValidationResult(json.validation);
        }
        setErrorText(json.error || `Upload failed with HTTP ${xhr.status}.`);
        resolve();
      };

      xhr.onerror = () => {
        activeXhrRef.current = null;
        setStage("error");
        setProgressPct(0);
        setErrorText("Network error while uploading project archive.");
        resolve();
      };

      xhr.onabort = () => {
        activeXhrRef.current = null;
        resolve();
      };

      xhr.open("POST", "/api/uploads");
      xhr.send(formData);
    });
  }

  async function packageAndUploadFiles(items: Array<{ path: string; file: File }>, label: string) {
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
      setErrorText("Selected folder contains no deployable frontend files.");
      return;
    }

    setStage("packaging");
    setErrorText(null);
    setProgressPct(10);
    setStatusText(`Packaging ${cleaned.length} files from "${label}"...`);

    try {
      const zipInput: Record<string, Uint8Array> = {};
      for (const item of cleaned) {
        const buf = new Uint8Array(await item.file.arrayBuffer());
        zipInput[item.path] = buf;
      }
      const compressed = zipSync(zipInput, { level: 6 });
      const blob = new Blob([Uint8Array.from(compressed)], { type: "application/zip" });
      const zipFile = new File([blob], `${label || "site"}.zip`, { type: "application/zip" });
      await uploadArchiveFile(zipFile, "folder", label || "folder-upload");
    } catch (err) {
      setStage("error");
      setErrorText(err instanceof Error ? err.message : "Failed to package folder for upload.");
    }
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

    // Check if dropped item is a single .zip file
    const rawFiles = Array.from(e.dataTransfer.files ?? []);
    if (rawFiles.length === 1 && rawFiles[0]!.name.toLowerCase().endsWith(".zip") && !entries[0]?.isDirectory) {
      await uploadArchiveFile(rawFiles[0]!, "zip", rawFiles[0]!.name);
      return;
    }

    // Folder or multi-file drop via FileSystemEntry API
    if (entries.length > 0 && entries.some((entry) => entry.isDirectory)) {
      const collected: Array<{ path: string; file: File }> = [];
      for (const entry of entries) {
        collected.push(...(await readDirectoryEntries(entry)));
      }
      const rootName = entries.length === 1 ? entries[0]!.name : "dropped-folder";
      await packageAndUploadFiles(collected, rootName);
      return;
    }

    if (rawFiles.length > 0) {
      const items = rawFiles.map((f) => ({
        path: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
        file: f,
      }));
      await packageAndUploadFiles(items, "selected-files");
      return;
    }

    setStage("error");
    setErrorText("Could not read dropped items. Try uploading a .zip archive instead.");
  }

  async function handleZipInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadArchiveFile(file, "zip", file.name);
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
    await packageAndUploadFiles(items, folderLabel);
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
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          onChange={handleZipInputChange}
          className="hidden"
          aria-label="Upload ZIP archive"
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
            ? "Drop folder or ZIP archive to deploy"
            : stage === "validated" && uploadedFileName
            ? `Ready: ${uploadedFileName}`
            : "Drag and drop your frontend folder or ZIP archive"}
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#9a9084]">
          Supports pre-built static HTML/CSS/JS bundles (instant deploy) as well as Vite and React
          source archives (up to 50 MiB, automatically excluding <code className="text-[#d7cfc3]">node_modules</code>).
        </p>

        {stage === "packaging" || stage === "uploading" ? (
          <div className="mt-5 w-full max-w-sm space-y-2">
            <div className="flex items-center justify-between text-xs text-[#d7cfc3]">
              <span className="truncate">{statusText}</span>
              <span className="font-mono text-[#f4ba4a]">{progressPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#221c16]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#d49b4b] to-[#f4ba4a] transition-all duration-200"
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
              onClick={() => zipInputRef.current?.click()}
            >
              <FileArchive className="h-4 w-4" />
              Browse ZIP File
            </Button>
          </div>
        )}

        <p className="mt-4 text-[11px] text-[#7c7369]">
          Tip: If your browser restricts recursive folder drops, compress your project into a{" "}
          <code className="text-[#9a9084]">.zip</code> archive and drop or browse it above.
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
              index.html:{" "}
              <strong className={validationResult.detectedFiles.hasIndexHtml ? "text-emerald-400" : "text-[#d7cfc3]"}>
                {validationResult.detectedFiles.hasIndexHtml ? "Found" : "None"}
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
