import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { invalidUuidResponse, isValidUuid } from "@/lib/security/validation";
import { uploadSourceArchive } from "@/lib/storage/artifacts";
import { MAX_UPLOAD_ARCHIVE_BYTES } from "@/lib/uploads/archive";
import { finalizeUploadedArchive } from "@/lib/uploads/server-upload";

export const maxDuration = 60;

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

  const projectId =
    typeof projectIdRaw === "string" && projectIdRaw.trim() ? projectIdRaw.trim() : null;
  if (projectId && !isValidUuid(projectId)) {
    return invalidUuidResponse("project");
  }

  const sourceType = sourceTypeRaw === "folder" ? "folder" : "zip";
  const originalFilename = file.name.slice(0, 180) || "project.zip";
  const projectName =
    typeof projectNameRaw === "string" && projectNameRaw.trim() ? projectNameRaw.trim() : null;
  const bytes = new Uint8Array(await file.arrayBuffer());

  return finalizeUploadedArchive({
    supabase,
    userId: user.id,
    request,
    bytes,
    originalFilename,
    sourceType,
    projectId,
    projectName,
    uploadId: randomUUID(),
    persistArchiveFn: uploadSourceArchive,
  });
}
