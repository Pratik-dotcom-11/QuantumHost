import Link from "next/link";
import { ArrowUpRight, Boxes, Globe, Plus, Settings2 } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { getPublicEnv } from "@/lib/env";
import { resolveProjectLinkPresentation } from "@/lib/hosting/urls";
import { formatRelativeTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyLinkButton } from "@/components/ui/copy-link-button";
import { EmptyState } from "@/components/ui/empty-state";
import {
  SpotlightCard,
  StaggerGroup,
  StaggerItem,
} from "@/components/motion/primitives";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const { supabase, user } = await requirePageUser();

  const [{ data: projects }, { data: domains }, { data: readyDeployments }] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, slug, framework, active_deployment_id, updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false }),
    supabase
      .from("custom_domains")
      .select("project_id, domain, verification_status, ssl_status")
      .eq("user_id", user.id),
    supabase
      .from("deployments")
      .select("id, production_url")
      .eq("user_id", user.id)
      .eq("status", "ready")
      .limit(200),
  ]);

  const { appUrl } = getPublicEnv();
  const depUrlMap = new Map<string, string | null>(
    (readyDeployments ?? []).map((d) => [d.id, d.production_url])
  );
  const domainMap = new Map<string, Array<{ domain: string; verification_status: string; ssl_status: string }>>();
  for (const dom of domains ?? []) {
    const arr = domainMap.get(dom.project_id) ?? [];
    arr.push(dom);
    domainMap.set(dom.project_id, arr);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-[-0.025em] text-[#f7f3ec]">
            Projects
          </h1>
          <p className="mt-1 text-sm text-[#9a9084]">
            Frontend sites and source bundles configured for drag-and-drop uploads, immutable releases, and global edge serving.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/projects/new">
            <Plus className="h-4 w-4" />
            New Deployment
          </Link>
        </Button>
      </div>

      {!projects?.length ? (
        <EmptyState
          icon={Boxes}
          title="No projects deployed yet"
          description="Drag and drop a frontend project folder or ZIP archive to publish your first live URL."
          action={
            <Button asChild size="sm">
              <Link href="/projects/new">Upload &amp; Deploy</Link>
            </Button>
          }
        />
      ) : (
        <StaggerGroup className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" viewport={false} stagger={0.055}>
          {projects.map((project) => {
            const projDomains = domainMap.get(project.id) ?? [];
            const activeCustom = projDomains.find(
              (d) => d.verification_status === "verified" && d.ssl_status === "active"
            );
            const activeProdUrl = project.active_deployment_id
              ? depUrlMap.get(project.active_deployment_id) ?? null
              : null;
            const link = resolveProjectLinkPresentation({
              appUrl,
              slug: project.slug,
              deploymentId: project.active_deployment_id ?? project.id,
              activeDeploymentProductionUrl: activeProdUrl,
              activeCustomDomain: activeCustom?.domain ?? null,
            });

            return (
              <StaggerItem key={project.id} className="flex">
                <SpotlightCard className="w-full">
                  <Card className="flex h-full flex-col justify-between border-0 bg-transparent shadow-none">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <CardTitle className="truncate text-base">
                            <Link href={`/projects/${project.id}`} className="hover:text-[#f4ba4a]">
                              {project.name}
                            </Link>
                          </CardTitle>
                          <p className="mt-1 truncate font-mono text-xs text-[#f4ba4a]">
                            {link.displayUrl}
                          </p>
                        </div>
                        <Badge variant="secondary">{project.framework}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="rounded-xl border border-[#26201a] bg-[#0f0c0a] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2 font-mono text-[#d7cfc3]">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <Globe className="h-3.5 w-3.5 shrink-0 text-[#f4ba4a]" />
                            <span className="truncate">{link.displayUrl}</span>
                          </div>
                          <CopyLinkButton
                            url={link.copyUrl}
                            size="sm"
                            variant="ghost"
                            className="h-6 shrink-0 px-2 text-[11px]"
                            label="Copy"
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#9a9084]">
                          <span>Framework: {project.framework}</span>
                          <span>Updated {formatRelativeTime(project.updated_at)}</span>
                        </div>
                        {projDomains.length > 0 ? (
                          <div className="mt-2 flex items-center gap-1.5 border-t border-[#221c16] pt-2 text-[11px] text-[#d7cfc3]">
                            <Globe className="h-3 w-3 text-[#f4ba4a]" />
                            <span className="truncate">
                              {projDomains.length} custom domain{projDomains.length > 1 ? "s" : ""}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <Button asChild variant="secondary" size="sm" className="flex-1">
                          <Link href={`/projects/${project.id}`}>
                            <Settings2 className="h-3.5 w-3.5" />
                            Manage / Rename
                          </Link>
                        </Button>
                        {project.active_deployment_id ? (
                          <Button asChild variant="outline" size="sm" className="flex-1">
                            <Link href={link.href} target="_blank">
                              Live Site
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                </SpotlightCard>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      )}
    </div>
  );
}
