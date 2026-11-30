import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveRequestAppUrl } from "@/lib/env";
import { RESERVED_PROJECT_SLUGS } from "@/lib/hosting/urls";
import {
  extractZipBufferToMap,
  MAX_UPLOAD_ARCHIVE_BYTES,
} from "@/lib/uploads/archive";
import { validateUploadedProjectFiles } from "@/lib/validation/project-validator";
import { slugify } from "@/lib/utils";
import type { Database, Json, StorageProviderType } from "@/types/database";

export async function finalizeUploadedArchive(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  request: Request;
  bytes: Uint8Array;
  originalFilename: string;
  sourceType: "zip" | "folder";
  projectId: string | null;
  projectName: string | null;
  uploadId: string;
  persistArchiveFn: (
    effectiveProjectId: string,
    uploadId: string,
    bytes: Uint8Array
  ) => Promise<{ provider: StorageProviderType; storageKey: string }>;
  onValidationErrorCleanup?: () => Promise<void>;
}) {
  const {
    supabase,
    userId,
    request,
    bytes,
    originalFilename,
    sourceType,
    projectName,
    uploadId,
    persistArchiveFn,
    onValidationErrorCleanup,
  } = params;
  let { projectId } = params;

  if (bytes.byteLength === 0) {
    if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }

  if (bytes.byteLength > MAX_UPLOAD_ARCHIVE_BYTES) {
    if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
    return NextResponse.json(
      {
        error: `Archive exceeds maximum size (${MAX_UPLOAD_ARCHIVE_BYTES / (1024 * 1024)} MiB). Remove build caches/node_modules before uploading.`,
      },
      { status: 413 }
    );
  }

  let configuredEnvKeys: string[] = [];
  if (projectId) {
    const [{ data: project }, { data: envRows }] = await Promise.all([
      supabase
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("project_env_vars")
        .select("key")
        .eq("project_id", projectId)
        .eq("user_id", userId),
    ]);

    if (!project) {
      if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
      return NextResponse.json({ error: "Target project not found" }, { status: 404 });
    }
    configuredEnvKeys = (envRows ?? []).map((e) => e.key);
  }

  let extracted;
  try {
    extracted = extractZipBufferToMap(bytes);
  } catch (extractErr) {
    if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
    return NextResponse.json(
      {
        error: extractErr instanceof Error ? extractErr.message : "Failed to extract ZIP archive",
      },
      { status: 400 }
    );
  }

  const validation = validateUploadedProjectFiles(extracted.files, configuredEnvKeys);
  if (!validation.valid) {
    if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
    return NextResponse.json(
      {
        error: validation.errors[0] || "Uploaded project failed validation.",
        validation,
      },
      { status: 422 }
    );
  }

  let createdProject: Record<string, unknown> | null = null;
  if (!projectId) {
    const rawName =
      (projectName && projectName.trim()) ||
      extracted.strippedWrapperDir ||
      originalFilename.replace(/\.(zip|html?)$/i, "") ||
      "quantum-site";
    const normalizedBase = slugify(rawName);
    const cleanBase = RESERVED_PROJECT_SLUGS.has(normalizedBase)
      ? `${normalizedBase}-site`
      : normalizedBase;

    const { data: existingSlugRow } = await supabase
      .from("projects")
      .select("id")
      .eq("slug", cleanBase)
      .maybeSingle();

    const candidateSlug = existingSlugRow
      ? `${cleanBase.slice(0, 52)}-${randomUUID().slice(0, 4)}`
      : cleanBase;

    const { data: newProj, error: projErr } = await supabase
      .from("projects")
      .insert({
        user_id: userId,
        name: rawName.slice(0, 64),
        slug: candidateSlug,
        framework: validation.detectedFramework,
        install_command: validation.recommendedConfig.installCommand,
        build_command: validation.recommendedConfig.buildCommand,
        output_directory: validation.recommendedConfig.outputDirectory,
      })
      .select("*")
      .single();

    if (projErr || !newProj) {
      if (onValidationErrorCleanup) await onValidationErrorCleanup().catch(() => undefined);
      return NextResponse.json(
        { error: projErr?.message || "Failed to provision project for upload" },
        { status: 500 }
      );
    }

    projectId = newProj.id;
    createdProject = newProj as Record<string, unknown>;

    const appUrl = resolveRequestAppUrl(request);
    await supabase.from("uptime_monitors").insert({
      project_id: newProj.id,
      user_id: userId,
      target_url: `${appUrl}/sites/${newProj.slug}`,
      interval_seconds: 300,
      is_enabled: true,
    });
  }

  let storageRef: { provider: StorageProviderType; storageKey: string };
  try {
    storageRef = await persistArchiveFn(projectId, uploadId, bytes);
  } catch (storageErr) {
    return NextResponse.json(
      {
        error:
          storageErr instanceof Error
            ? storageErr.message
            : "Failed to persist uploaded archive to object storage",
      },
      { status: 502 }
    );
  }

  const { data: uploadRecord, error: insertErr } = await supabase
    .from("project_uploads")
    .insert({
      id: uploadId,
      project_id: projectId,
      user_id: userId,
      source_type: sourceType,
      original_filename: originalFilename,
      storage_provider: storageRef.provider,
      storage_key: storageRef.storageKey,
      archive_size_bytes: bytes.byteLength,
      file_count: extracted.fileCount,
      detected_framework: validation.detectedFramework,
      upload_kind: validation.uploadKind,
      validation_report: validation as unknown as Json,
    })
    .select("*")
    .single();

  if (insertErr || !uploadRecord) {
    const status = insertErr?.code === "42P01" ? 503 : 500;
    return NextResponse.json(
      {
        error:
          insertErr?.code === "42P01"
            ? "Database migration pending: apply supabase/migrations/202611280007_rebuild_upload_platform.sql in Supabase."
            : insertErr?.message || "Failed to record project upload",
      },
      { status }
    );
  }

  return NextResponse.json(
    {
      upload: uploadRecord,
      project: createdProject,
      validation,
    },
    { status: 201 }
  );
}
