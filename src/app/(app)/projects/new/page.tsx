import { requirePageUser } from "@/lib/auth";
import { NewProjectWizard } from "@/components/projects/new-project-wizard";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ projectId?: string }>;
}) {
  const { projectId } = await searchParams;
  const { supabase, user } = await requirePageUser();

  const { data: projects } = await supabase
    .from("projects")
    .select("id, name, slug, framework, install_command, build_command, output_directory, node_version")
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium tracking-[-0.025em] text-[#f7f3ec]">
          New Deployment
        </h1>
        <p className="mt-1 text-sm text-[#9a9084]">
          Drag and drop a frontend project folder or ZIP archive, validate configuration, and
          publish live.
        </p>
      </div>
      <NewProjectWizard
        existingProjects={projects ?? []}
        initialProjectId={projectId || ""}
      />
    </div>
  );
}
