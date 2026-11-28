import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiUser } from "@/lib/auth";
import { resolveRequestAppUrl } from "@/lib/env";
import { slugify } from "@/lib/utils";

const createProjectSchema = z.object({
  name: z.string().min(2).max(64),
  slug: z.string().min(3).max(63).optional(),
  description: z.string().max(500).nullable().optional(),
  framework: z.enum(["nextjs", "vite", "react", "astro", "static", "node", "custom"]).default("static"),
  rootDirectory: z.string().min(1).max(200).default("."),
  installCommand: z.string().max(300).default(""),
  buildCommand: z.string().max(300).default(""),
  outputDirectory: z.string().min(1).max(200).default("."),
  nodeVersion: z.enum(["18", "20", "22", "24"]).default("20"),
});

export async function GET() {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  const { data, error } = await supabase
    .from("projects")
    .select(
      "id, name, slug, description, framework, root_directory, install_command, build_command, output_directory, node_version, active_deployment_id, created_at, updated_at"
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ projects: data ?? [] });
}

export async function POST(request: Request) {
  const { supabase, user, unauthorizedResponse } = await requireApiUser();
  if (unauthorizedResponse || !user) return unauthorizedResponse!;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const normalizedSlug = slugify(input.slug || input.name);

  const { data: project, error: insertError } = await supabase
    .from("projects")
    .insert({
      user_id: user.id,
      name: input.name.trim(),
      slug: normalizedSlug,
      description: input.description?.trim() || null,
      framework: input.framework,
      root_directory: input.rootDirectory.trim(),
      install_command: input.installCommand.trim(),
      build_command: input.buildCommand.trim(),
      output_directory: input.outputDirectory.trim(),
      node_version: input.nodeVersion,
    })
    .select(
      "id, name, slug, description, framework, root_directory, install_command, build_command, output_directory, node_version, active_deployment_id, created_at"
    )
    .single();

  if (insertError || !project) {
    const isDuplicateSlug = insertError?.code === "23505";
    return NextResponse.json(
      {
        error: isDuplicateSlug
          ? `A project with slug "${normalizedSlug}" already exists. Choose another slug.`
          : insertError?.message || "Failed to create project",
      },
      { status: isDuplicateSlug ? 409 : 500 }
    );
  }

  const appUrl = resolveRequestAppUrl(request);
  await supabase.from("uptime_monitors").insert({
    project_id: project.id,
    user_id: user.id,
    target_url: `${appUrl}/sites/${project.slug}`,
    interval_seconds: 300,
    is_enabled: true,
  });

  return NextResponse.json({ project }, { status: 201 });
}
