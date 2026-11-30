import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { resolveRequestAppUrl } from "@/lib/env";
import { buildDeploymentHostingUrls, validateProjectSlug } from "@/lib/hosting/urls";
import { invalidUuidResponse, isValidUuid } from "@/lib/security/validation";
import type { Database } from "@/types/database";

const updateProjectSchema = z.object({
  name: z.string().min(2).max(64).optional(),
  slug: z.string().min(3).max(60).optional(),
  description: z.string().max(500).nullable().optional(),
  framework: z.enum(["nextjs", "vite", "react", "astro", "static", "node", "custom"]).optional(),
  rootDirectory: z.string().min(1).max(200).optional(),
  installCommand: z.string().max(300).optional(),
  buildCommand: z.string().max(300).optional(),
  outputDirectory: z.string().min(1).max(200).optional(),
  nodeVersion: z.enum(["18", "20", "22", "24"]).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidUuidResponse("project");
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const { data: project, error } = await supabase
    .from("projects")
    .select(
      "id, name, slug, description, framework, root_directory, install_command, build_command, output_directory, node_version, active_deployment_id, created_at, updated_at"
    )
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  return NextResponse.json({ project });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidUuidResponse("project");
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = updateProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { data: existingProject } = await supabase
    .from("projects")
    .select("id, slug")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!existingProject) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const updates: Database["public"]["Tables"]["projects"]["Update"] = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name.trim();
  if (parsed.data.slug !== undefined) {
    const slugCheck = validateProjectSlug(parsed.data.slug);
    if (!slugCheck.valid) {
      return NextResponse.json(
        { error: slugCheck.error || "Invalid project link slug." },
        { status: 400 }
      );
    }
    updates.slug = slugCheck.slug;
  }
  if (parsed.data.description !== undefined) {
    updates.description = parsed.data.description?.trim() || null;
  }
  if (parsed.data.framework !== undefined) updates.framework = parsed.data.framework;
  if (parsed.data.rootDirectory !== undefined) {
    updates.root_directory = parsed.data.rootDirectory.trim();
  }
  if (parsed.data.installCommand !== undefined) {
    updates.install_command = parsed.data.installCommand.trim();
  }
  if (parsed.data.buildCommand !== undefined) updates.build_command = parsed.data.buildCommand.trim();
  if (parsed.data.outputDirectory !== undefined) {
    updates.output_directory = parsed.data.outputDirectory.trim();
  }
  if (parsed.data.nodeVersion !== undefined) updates.node_version = parsed.data.nodeVersion;

  const { data, error } = await supabase
    .from("projects")
    .update(updates)
    .eq("id", id)
    .eq("user_id", user.id)
    .select(
      "id, name, slug, description, framework, root_directory, install_command, build_command, output_directory, node_version, active_deployment_id, updated_at"
    )
    .maybeSingle();

  if (error || !data) {
    const isDuplicateSlug = error?.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicateSlug
          ? `Deployed link slug "${updates.slug}" is already taken. Choose another name.`
          : error?.message || "Project not found",
      },
      { status: isDuplicateSlug ? 409 : error ? 500 : 404 }
    );
  }

  // Keep uptime monitor & edge deployment URLs synced when slug changes
  if (data.slug !== existingProject.slug) {
    const appUrl = resolveRequestAppUrl(request);
    const urls = buildDeploymentHostingUrls({
      appUrl,
      slug: data.slug,
      deploymentId: data.active_deployment_id ?? data.id,
    });

    await Promise.all([
      supabase
        .from("uptime_monitors")
        .update({ target_url: urls.productionUrl })
        .eq("project_id", id)
        .eq("user_id", user.id),
      supabase
        .from("deployments")
        .update({ production_url: urls.productionUrl })
        .eq("project_id", id)
        .eq("user_id", user.id)
        .eq("environment", "production")
        .in("hosting_provider", ["quantumhost-edge", "cloudflare-saas"]),
    ]);
  }

  return NextResponse.json({ project: data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isValidUuid(id)) return invalidUuidResponse("project");
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const { error } = await supabase
    .from("projects")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
