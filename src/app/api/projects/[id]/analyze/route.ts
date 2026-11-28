import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { analyzeDeployReadiness } from "@/lib/intelligence/deploy-analyzer";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { invalidUuidResponse, isValidUuid } from "@/lib/security/validation";
import { downloadSourceArchive } from "@/lib/storage/artifacts";
import { extractZipBufferToMap } from "@/lib/uploads/archive";
import { validateUploadedProjectFiles } from "@/lib/validation/project-validator";
import type { FrameworkType, StorageProviderType } from "@/types/database";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidUuidResponse("project");
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const rl = checkRateLimit(`deploy-analyze:${user.id}`, 20, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  const [{ data: project }, { data: envRows }, { data: latestUpload }] = await Promise.all([
    supabase
      .from("projects")
      .select(
        "id, name, framework, root_directory, install_command, build_command, output_directory, node_version"
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("project_env_vars")
      .select("key")
      .eq("project_id", id)
      .eq("user_id", user.id),
    supabase
      .from("project_uploads")
      .select("id, storage_provider, storage_key")
      .eq("project_id", id)
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const configuredEnvKeys = (envRows ?? []).map((e) => e.key);

  if (latestUpload) {
    try {
      const bytes = await downloadSourceArchive(
        latestUpload.storage_provider as StorageProviderType,
        latestUpload.storage_key
      );
      const extracted = extractZipBufferToMap(bytes);
      const validation = validateUploadedProjectFiles(extracted.files, configuredEnvKeys);
      return NextResponse.json({
        report: validation.intelligence,
        validation,
        uploadId: latestUpload.id,
      });
    } catch {
      // Fall back to static project settings inspection if archive is unreachable
    }
  }

  const report = analyzeDeployReadiness({
    framework: project.framework as FrameworkType,
    installCommand: project.install_command,
    buildCommand: project.build_command,
    outputDirectory: project.output_directory,
    nodeVersion: project.node_version,
    rootFiles: [],
    packageJsonRaw: null,
    configuredEnvKeys,
  });

  return NextResponse.json({ report });
}
