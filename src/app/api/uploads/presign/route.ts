import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { getServerSupabaseServiceKey } from "@/lib/env";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { resolveStorageProvider } from "@/lib/storage/artifacts";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAX_UPLOAD_ARCHIVE_BYTES } from "@/lib/uploads/archive";

const presignSchema = z.object({
  filename: z.string().min(1).max(200),
  sizeBytes: z.number().int().positive(),
  sourceType: z.enum(["zip", "folder"]).default("zip"),
  projectId: z.string().uuid().optional().nullable(),
});

export async function POST(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const rl = checkRateLimit(`upload:${user.id}`, 30, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = presignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid upload metadata", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.sizeBytes > MAX_UPLOAD_ARCHIVE_BYTES) {
    return NextResponse.json(
      {
        error: `Archive exceeds maximum size (${MAX_UPLOAD_ARCHIVE_BYTES / (1024 * 1024)} MiB). Remove build caches/node_modules before uploading.`,
      },
      { status: 413 }
    );
  }

  if (parsed.data.projectId) {
    const { data: project } = await supabase
      .from("projects")
      .select("id")
      .eq("id", parsed.data.projectId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!project) {
      return NextResponse.json({ error: "Target project not found" }, { status: 404 });
    }
  }

  const provider = resolveStorageProvider();
  if (provider !== "supabase" || !getServerSupabaseServiceKey()) {
    return NextResponse.json({ mode: "multipart", storageProvider: provider });
  }

  const uploadId = randomUUID();
  const storageKey = `${user.id}/${uploadId}/source.zip`;
  const admin = createAdminClient();

  const primary = await admin.storage
    .from("uploads")
    .createSignedUploadUrl(storageKey, { upsert: true });

  if (!primary.error && primary.data?.signedUrl) {
    return NextResponse.json({
      mode: "supabase_signed_url",
      storageProvider: "supabase",
      bucket: "uploads",
      uploadId,
      storageKey,
      signedUrl: primary.data.signedUrl,
      token: primary.data.token,
    });
  }

  // Fallback to "deployments" bucket under _uploads/ prefix if "uploads" bucket isn't present yet
  const fallbackObjectPath = `_uploads/${storageKey}`;
  const fallback = await admin.storage
    .from("deployments")
    .createSignedUploadUrl(fallbackObjectPath, { upsert: true });

  if (!fallback.error && fallback.data?.signedUrl) {
    return NextResponse.json({
      mode: "supabase_signed_url",
      storageProvider: "supabase",
      bucket: "deployments",
      uploadId,
      storageKey,
      signedUrl: fallback.data.signedUrl,
      token: fallback.data.token,
    });
  }

  return NextResponse.json(
    {
      error:
        primary.error?.message ||
        fallback.error?.message ||
        "Failed to generate direct upload URL.",
    },
    { status: 502 }
  );
}
