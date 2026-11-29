import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { resolveHostingProviderAdapter } from "@/lib/deployments/hosting-adapter";
import { resolveRequestAppUrl } from "@/lib/env";
import { buildDeploymentHostingUrls } from "@/lib/hosting/urls";
import { enqueueBuildJob } from "@/lib/queue/bullmq";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/security/rate-limit";
import { invalidUuidResponse, isValidUuid } from "@/lib/security/validation";
import { executeStaticPrebuiltDeployment } from "@/lib/worker/build-runner";

export const maxDuration = 60;

const createDeploymentSchema = z.object({
  projectId: z.string().uuid(),
  uploadId: z.string().uuid().optional(),
  environment: z.enum(["production", "preview"]).default("production"),
  sourceLabel: z.string().max(240).optional(),
  triggerSource: z.enum(["upload", "redeploy", "api", "manual"]).default("upload"),
});

export async function GET(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  if (projectId && !isValidUuid(projectId)) {
    return invalidUuidResponse("project");
  }

  let query = supabase
    .from("deployments")
    .select(
      "id, project_id, upload_id, deployment_number, status, environment, trigger_source, source_label, artifact_storage_provider, artifact_size_bytes, preview_url, production_url, build_duration_ms, error_summary, rollback_from_deployment_id, started_at, finished_at, created_at"
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);

  if (projectId) {
    query = query.eq("project_id", projectId);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deployments: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const rl = checkRateLimit(`deploy:${user.id}`, 15, 60_000);
  if (!rl.allowed) return rateLimitExceededResponse(rl);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = createDeploymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: project } = await supabase
    .from("projects")
    .select("id, slug, name, framework, install_command, build_command, output_directory")
    .eq("id", parsed.data.projectId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const uploadQuery = supabase
    .from("project_uploads")
    .select(
      "id, original_filename, source_type, upload_kind, detected_framework, file_count, validation_report"
    )
    .eq("project_id", project.id)
    .eq("user_id", user.id);

  const { data: targetUpload } = parsed.data.uploadId
    ? await uploadQuery.eq("id", parsed.data.uploadId).maybeSingle()
    : await uploadQuery.order("created_at", { ascending: false }).limit(1).maybeSingle();

  if (!targetUpload) {
    return NextResponse.json(
      { error: "No uploaded folder or ZIP archive found for this project. Upload files first." },
      { status: 400 }
    );
  }

  if (targetUpload.upload_kind === "invalid") {
    return NextResponse.json(
      { error: "Selected upload failed validation and cannot be deployed." },
      { status: 422 }
    );
  }

  const sourceLabel =
    parsed.data.sourceLabel?.trim() ||
    `${targetUpload.source_type === "folder" ? "Folder" : "ZIP"}: ${targetUpload.original_filename}`;

  const { data: deployment, error: insertError } = await supabase
    .from("deployments")
    .insert({
      project_id: project.id,
      user_id: user.id,
      upload_id: targetUpload.id,
      status: "queued",
      environment: parsed.data.environment,
      trigger_source: parsed.data.uploadId ? parsed.data.triggerSource : "redeploy",
      source_label: sourceLabel,
    })
    .select("id, deployment_number, status, environment, source_label, upload_id, created_at")
    .single();

  if (insertError || !deployment) {
    return NextResponse.json(
      { error: insertError?.message || "Failed to create deployment record" },
      { status: 500 }
    );
  }

  const appUrl = resolveRequestAppUrl(request);
  const hostingUrls = buildDeploymentHostingUrls({
    appUrl,
    slug: project.slug,
    deploymentId: deployment.id,
  });
  const adapter = resolveHostingProviderAdapter();
  const previewUrl = hostingUrls.previewUrl;
  const productionUrl =
    parsed.data.environment === "production" ? hostingUrls.productionUrl : null;

  await supabase
    .from("deployments")
    .update({
      hosting_provider: adapter.name,
      preview_url: previewUrl,
      production_url: productionUrl,
    })
    .eq("id", deployment.id)
    .eq("user_id", user.id);

  await supabase.from("deployment_logs").insert({
    deployment_id: deployment.id,
    project_id: project.id,
    user_id: user.id,
    seq: 1,
    level: "system",
    stage: "queue",
    message: `Queued ${parsed.data.environment} deployment #${deployment.deployment_number} (${sourceLabel}).`,
  });

  const isPrebuiltStatic =
    targetUpload.upload_kind === "pre_built_static" &&
    !project.install_command.trim() &&
    !project.build_command.trim();

  const validationReport = targetUpload.validation_report as {
    detectedFiles?: { hasDistOrBuildDir?: boolean };
  } | null;
  const hasPrebuiltDist = Boolean(validationReport?.detectedFiles?.hasDistOrBuildDir);
  const hasRedisConfigured = Boolean(process.env.REDIS_URL?.trim());

  async function runDirectStaticDeploy(allowPrebuiltSubdirFallback: boolean) {
    const result = await executeStaticPrebuiltDeployment(
      {
        deploymentId: deployment!.id,
        projectId: project!.id,
        userId: user!.id,
        environment: parsed.data!.environment,
      },
      { appUrlOverride: appUrl, allowPrebuiltSubdirFallback }
    );

    return NextResponse.json(
      {
        deployment: {
          ...deployment,
          status: result.status,
          preview_url: result.previewUrl,
          production_url: result.productionUrl,
          artifact_size_bytes: result.sizeBytes,
          build_duration_ms: result.durationMs,
        },
      },
      { status: 201 }
    );
  }

  // Skip pointless localhost Redis TCP timeout on serverless when Redis is not configured
  if (isPrebuiltStatic && !hasRedisConfigured) {
    try {
      return await runDirectStaticDeploy(false);
    } catch (staticErr) {
      const msg =
        staticErr instanceof Error ? staticErr.message : "Static deployment execution failed";
      return NextResponse.json({ error: msg, deploymentId: deployment.id }, { status: 500 });
    }
  }

  try {
    const jobId = await enqueueBuildJob({
      deploymentId: deployment.id,
      projectId: project.id,
      userId: user.id,
      environment: parsed.data.environment,
    });

    await supabase
      .from("deployments")
      .update({ job_id: jobId })
      .eq("id", deployment.id)
      .eq("user_id", user.id);

    return NextResponse.json(
      { deployment: { ...deployment, preview_url: previewUrl, production_url: productionUrl, job_id: jobId } },
      { status: 201 }
    );
  } catch (err) {
    // Pure static HTML/CSS/JS bundles (or projects that already include a built dist/ folder)
    // can deploy directly via object storage + verification without executing user build scripts.
    if (isPrebuiltStatic || hasPrebuiltDist) {
      try {
        return await runDirectStaticDeploy(hasPrebuiltDist);
      } catch (staticErr) {
        const msg =
          staticErr instanceof Error ? staticErr.message : "Static deployment execution failed";
        return NextResponse.json({ error: msg, deploymentId: deployment.id }, { status: 500 });
      }
    }

    const errorMessage =
      err instanceof Error ? err.message : "Failed to enqueue deployment job";

    await supabase
      .from("deployments")
      .update({
        status: "failed",
        error_summary: errorMessage,
        finished_at: new Date().toISOString(),
      })
      .eq("id", deployment.id)
      .eq("user_id", user.id);

    await supabase.from("deployment_logs").insert({
      deployment_id: deployment.id,
      project_id: project.id,
      user_id: user.id,
      seq: 2,
      level: "error",
      stage: "queue",
      message: errorMessage,
    });

    return NextResponse.json(
      {
        error:
          "Cloud source builds (Vite/React) require Redis & the isolated build worker (`npm run worker:dev`). For instant serverless deploy, run `npm run build` locally and drop the `dist/` folder or ZIP.",
        details: errorMessage,
        deploymentId: deployment.id,
      },
      { status: 503 }
    );
  }
}
