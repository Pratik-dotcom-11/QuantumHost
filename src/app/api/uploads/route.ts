import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { resolveRequestAppUrl } from "@/lib/env";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { invalidUuidResponse, isValidUuid } from "@/lib/security/validation";
import { uploadSourceArchive } from "@/lib/storage/artifacts";
import {
  MAX_UPLOAD_ARCHIVE_BYTES,
  extractZipBufferToMap,
} from "@/lib/uploads/archive";
import { validateUploadedProjectFiles } from "@/lib/validation/project-validator";
import { slugify } from "@/lib/utils";
import type { Json } from "@/types/database";

export async function GET(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  if (projectId && !isValidUuid(projectId)) {
    return invalidUuidResponse("project");
  }

  let query = supabase
    .from("project_uploads")
    .select(
      "id, project_id, source_type, original_filename, storage_provider, archive_size_bytes, file_count, detected_framework, upload_kind, validation_report, created_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (projectId) {
    query = query.eq("project_id", projectId);
  }

  const { data, error } = await query;
  if (error) {
    const status = error.code === "42P01" ? 503 : 500;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ uploads: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const rl = checkRateLimit(`upload:${user.id}`, 20, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Upload request must be multipart/form-data containing a project ZIP archive." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  const projectIdRaw = formData.get("projectId");
  const projectNameRaw = formData.get("projectName");
  const sourceTypeRaw = formData.get("sourceType");

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Missing archive file. Drag a folder or select a .zip archive to upload." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
  }

  if (file.size > MAX_UPLOAD_ARCHIVE_BYTES) {
    return NextResponse.json(
      {
        error: `Archive exceeds maximum size (${MAX_UPLOAD_ARCHIVE_BYTES / (1024 * 1024)} MiB). Remove build caches/node_modules before uploading.`,
      },
      { status: 413 }
    );
  }

  const sourceType = sourceTypeRaw === "folder" ? "folder" : "zip";
  const originalFilename = file.name.slice(0, 180) || "project.zip";

  let projectId: string | null =
    typeof projectIdRaw === "string" && projectIdRaw.trim() ? projectIdRaw.trim() : null;

  if (projectId && !isValidUuid(projectId)) {
    return invalidUuidResponse("project");
  }

  let configuredEnvKeys: string[] = [];

  if (projectId) {
    const [{ data: project }, { data: envRows }] = await Promise.all([
      supabase
        .from("projects")
        .select("id")
        .eq("id", projectId)
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("project_env_vars")
        .select("key")
        .eq("project_id", projectId)
        .eq("user_id", user.id),
    ]);

    if (!project) {
      return NextResponse.json({ error: "Target project not found" }, { status: 404 });
    }
    configuredEnvKeys = (envRows ?? []).map((e) => e.key);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  let extracted;
  try {
    extracted = extractZipBufferToMap(bytes);
  } catch (extractErr) {
    return NextResponse.json(
      {
        error: extractErr instanceof Error ? extractErr.message : "Failed to extract ZIP archive",
      },
      { status: 400 }
    );
  }

  const validation = validateUploadedProjectFiles(extracted.files, configuredEnvKeys);
  if (!validation.valid) {
    return NextResponse.json(
      {
        error: validation.errors[0] || "Uploaded project failed validation.",
        validation,
      },
      { status: 422 }
    );
  }

  // Create project automatically if no projectId was provided (Netlify-style instant drop)
  let createdProject: Record<string, unknown> | null = null;
  if (!projectId) {
    const rawName =
      (typeof projectNameRaw === "string" && projectNameRaw.trim()) ||
      extracted.strippedWrapperDir ||
      originalFilename.replace(/\.zip$/i, "") ||
      "quantum-site";
    const baseSlug = slugify(rawName);
    const uniqueSuffix = randomUUID().slice(0, 6);
    const candidateSlug = baseSlug.length >= 3 ? `${baseSlug.slice(0, 54)}-${uniqueSuffix}` : `site-${uniqueSuffix}`;

    const { data: newProj, error: projErr } = await supabase
      .from("projects")
      .insert({
        user_id: user.id,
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
      user_id: user.id,
      target_url: `${appUrl}/sites/${newProj.slug}`,
      interval_seconds: 300,
      is_enabled: true,
    });
  }

  const uploadId = randomUUID();
  let storageRef;
  try {
    storageRef = await uploadSourceArchive(projectId, uploadId, bytes);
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
      user_id: user.id,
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
