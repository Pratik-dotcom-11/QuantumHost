import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { downloadSourceArchive } from "@/lib/storage/artifacts";
import { finalizeUploadedArchive } from "@/lib/uploads/server-upload";

export const maxDuration = 60;

const completeUploadSchema = z.object({
  uploadId: z.string().uuid(),
  bucket: z.enum(["uploads", "deployments"]).default("uploads"),
  storageKey: z.string().min(10).max(400),
  originalFilename: z.string().min(1).max(200),
  sourceType: z.enum(["zip", "folder"]).default("zip"),
  projectId: z.string().uuid().optional().nullable(),
  projectName: z.string().max(80).optional().nullable(),
});

export async function POST(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const rl = checkRateLimit(`upload-complete:${user.id}`, 30, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = completeUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid upload completion payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { uploadId, bucket, storageKey, originalFilename, sourceType, projectId, projectName } =
    parsed.data;

  // Enforce strict user-namespace ownership so users cannot reference another user's object
  const expectedKey = `${user.id}/${uploadId}/source.zip`;
  if (storageKey !== expectedKey) {
    return NextResponse.json({ error: "Invalid upload storage key ownership." }, { status: 403 });
  }

  let bytes: Uint8Array;
  try {
    bytes = await downloadSourceArchive("supabase", storageKey);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to retrieve uploaded archive from storage: ${err.message}`
            : "Uploaded archive not found in object storage.",
      },
      { status: 404 }
    );
  }

  const objectPathInBucket = bucket === "deployments" ? `_uploads/${storageKey}` : storageKey;
  const admin = createAdminClient();

  return finalizeUploadedArchive({
    supabase,
    userId: user.id,
    request,
    bytes,
    originalFilename: originalFilename.slice(0, 180),
    sourceType,
    projectId: projectId ?? null,
    projectName: projectName ?? null,
    uploadId,
    // Archive is already stored in Supabase Storage at `storageKey`
    persistArchiveFn: async () => ({
      provider: "supabase",
      storageKey,
    }),
    onValidationErrorCleanup: async () => {
      await admin.storage.from(bucket).remove([objectPathInBucket]);
    },
  });
}
