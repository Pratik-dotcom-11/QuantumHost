"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Rocket, Sparkles } from "lucide-react";
import { FRAMEWORK_PRESETS } from "@/lib/frameworks";
import { slugify } from "@/lib/utils";
import type { FrameworkType } from "@/types/database";
import { DeployIntelligencePanel } from "@/components/intelligence/deploy-intelligence-panel";
import {
  DragDropDeployZone,
  type UploadedArchiveResponse,
} from "@/components/projects/drag-drop-deploy-zone";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyLinkButton } from "@/components/ui/copy-link-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";

interface ExistingProjectOption {
  id: string;
  name: string;
  slug: string;
  framework: string;
  install_command: string;
  build_command: string;
  output_directory: string;
  node_version: string;
}

export function NewProjectWizard({
  existingProjects = [],
  initialProjectId = "",
}: {
  existingProjects?: ExistingProjectOption[];
  initialProjectId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const initialProj = existingProjects.find((p) => p.id === initialProjectId) ?? null;

  const [targetProjectId, setTargetProjectId] = useState(initialProj?.id ?? "");
  const [name, setName] = useState(initialProj?.name ?? "");
  const [slug, setSlug] = useState(initialProj?.slug ?? "");
  const [framework, setFramework] = useState<FrameworkType>(
    (initialProj?.framework as FrameworkType) ?? "static"
  );
  const [installCommand, setInstallCommand] = useState(initialProj?.install_command ?? "");
  const [buildCommand, setBuildCommand] = useState(initialProj?.build_command ?? "");
  const [outputDirectory, setOutputDirectory] = useState(initialProj?.output_directory ?? ".");
  const [nodeVersion, setNodeVersion] = useState<"18" | "20" | "22" | "24">(
    (initialProj?.node_version as "18" | "20" | "22" | "24") ?? "20"
  );
  const [environment, setEnvironment] = useState<"production" | "preview">("production");
  const [uploaded, setUploaded] = useState<UploadedArchiveResponse | null>(null);

  const [deploying, setDeploying] = useState(false);
  const [deployStepLabel, setDeployStepLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleSelectExistingProject(id: string) {
    setTargetProjectId(id);
    const proj = existingProjects.find((p) => p.id === id);
    if (proj) {
      setName(proj.name);
      setSlug(proj.slug);
      setFramework(proj.framework as FrameworkType);
      setInstallCommand(proj.install_command);
      setBuildCommand(proj.build_command);
      setOutputDirectory(proj.output_directory);
      setNodeVersion(proj.node_version as "18" | "20" | "22" | "24");
    } else {
      setName("");
      setSlug("");
      setFramework("static");
      setInstallCommand("");
      setBuildCommand("");
      setOutputDirectory(".");
    }
  }

  function handleFrameworkChange(nextFramework: FrameworkType) {
    setFramework(nextFramework);
    const preset = FRAMEWORK_PRESETS[nextFramework];
    if (preset) {
      setInstallCommand(preset.installCommand);
      setBuildCommand(preset.buildCommand);
      setOutputDirectory(preset.outputDirectory);
    }
  }

  function handleUploaded(res: UploadedArchiveResponse) {
    setUploaded(res);
    setError(null);

    if (res.project && !targetProjectId) {
      setTargetProjectId(res.project.id);
      setName(res.project.name);
      setSlug(res.project.slug);
    }

    const rec = res.validation.recommendedConfig;
    setFramework(rec.framework);
    setInstallCommand(rec.installCommand);
    setBuildCommand(rec.buildCommand);
    setOutputDirectory(rec.outputDirectory);

    toast({
      title: "Archive validated",
      description:
        res.validation.uploadKind === "pre_built_static"
          ? "Pre-built static bundle detected. Ready for instant edge deployment."
          : `Detected ${rec.framework} source project. Review build settings and deploy.`,
      variant: "success",
    });
  }

  async function handleDeploy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!uploaded) {
      setError("Drag and drop a frontend project folder or upload a .zip archive first.");
      return;
    }

    const projectId = targetProjectId || uploaded.upload.project_id;
    const referenceProject =
      existingProjects.find((p) => p.id === projectId) ?? uploaded.project ?? null;
    const hasConfigChanges =
      !referenceProject ||
      (name.trim() && name.trim() !== referenceProject.name) ||
      (slug.trim() && slug.trim() !== referenceProject.slug) ||
      framework !== referenceProject.framework ||
      installCommand !== referenceProject.install_command ||
      buildCommand !== referenceProject.build_command ||
      (outputDirectory.trim() || ".") !== (referenceProject.output_directory || ".") ||
      (nodeVersion &&
        "node_version" in referenceProject &&
        nodeVersion !== referenceProject.node_version);

    setDeploying(true);
    try {
      if (hasConfigChanges) {
        setDeployStepLabel("Saving build configuration...");
        const patchRes = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim() || undefined,
            slug: slug.trim() || undefined,
            framework,
            installCommand,
            buildCommand,
            outputDirectory: outputDirectory.trim() || ".",
            nodeVersion,
          }),
        });
        if (!patchRes.ok) {
          const pj = (await patchRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(pj.error || "Failed to update project build configuration.");
        }
      }

      setDeployStepLabel(
        uploaded.validation.uploadKind === "pre_built_static"
          ? "Publishing static assets to edge storage and verifying live route..."
          : "Dispatching build job to deployment pipeline..."
      );
      const depRes = await fetch("/api/deployments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          uploadId: uploaded.upload.id,
          environment,
          triggerSource: "upload",
          sourceLabel: `${uploaded.upload.source_type === "folder" ? "Folder" : "ZIP"}: ${
            uploaded.upload.original_filename
          }`,
        }),
      });

      const depJson = (await depRes.json()) as {
        deployment?: { id: string; deployment_number?: number };
        deploymentId?: string;
        error?: string;
      };

      if (!depRes.ok) {
        toast({
          title: "Deployment failed to start",
          description: depJson.error || "Check logs for details.",
          variant: "error",
        });
        if (depJson.deploymentId) {
          router.push(`/deployments/${depJson.deploymentId}`);
          return;
        }
        throw new Error(depJson.error || "Failed to start deployment.");
      }

      toast({
        title: "Deployment started",
        description: `Deploying ${name || "project"} to ${environment}...`,
        variant: "success",
      });
      router.push(`/deployments/${depJson.deployment!.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deployment error");
    } finally {
      setDeploying(false);
      setDeployStepLabel(null);
    }
  }

  return (
    <form onSubmit={handleDeploy} className="space-y-6">
      {error ? (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/12 p-3 text-xs text-rose-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Step 1: Project Target & Drag-and-Drop Upload */}
      <Card>
        <CardHeader>
          <CardTitle>1. Drop Frontend Project or ZIP Archive</CardTitle>
          <CardDescription>
            Drag a folder or ZIP onto QuantumHost. We automatically detect static HTML sites vs Vite
            / React builds and validate entry files before deployment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {existingProjects.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="targetProject">Destination Project</Label>
                <Select
                  id="targetProject"
                  value={targetProjectId}
                  onChange={(e) => handleSelectExistingProject(e.target.value)}
                >
                  <option value="">Create new project automatically from upload</option>
                  {existingProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.slug})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="deployEnv">Deployment Environment</Label>
                <Select
                  id="deployEnv"
                  value={environment}
                  onChange={(e) => setEnvironment(e.target.value as "production" | "preview")}
                >
                  <option value="production">Production (live site URL)</option>
                  <option value="preview">Preview (immutable preview URL)</option>
                </Select>
              </div>
            </div>
          ) : null}

          <DragDropDeployZone
            projectId={targetProjectId || undefined}
            projectName={name || undefined}
            onUploaded={handleUploaded}
          />
        </CardContent>
      </Card>

      {/* Step 2: Build Configuration & Deploy Intelligence */}
      <Card>
        <CardHeader>
          <CardTitle>2. Project &amp; Build Configuration</CardTitle>
          <CardDescription>
            Auto-populated from your uploaded files. For pre-built static HTML/CSS/JS bundles,
            build commands stay empty.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="projName">Project Name</Label>
              <Input
                id="projName"
                value={name}
                onChange={(e) => {
                  const nextName = e.target.value;
                  setName(nextName);
                  if (!targetProjectId || uploaded) {
                    setSlug(slugify(nextName));
                  }
                }}
                placeholder="my-landing-site"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="projSlug">Deployed Link Slug (Editable)</Label>
                {slug ? (
                  <CopyLinkButton
                    url={`/sites/${slug}`}
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px]"
                    label="Copy"
                  />
                ) : null}
              </div>
              <Input
                id="projSlug"
                value={slug}
                onChange={(e) =>
                  setSlug(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]+/g, "-")
                      .replace(/^-+/, "")
                  )
                }
                placeholder="my-landing-site"
              />
              {slug ? (
                <p className="truncate font-mono text-[11px] text-[#9a9084]">
                  Link preview: <span className="text-[#f4ba4a]">{slug}</span> ·{" "}
                  <span className="text-[#d7cfc3]">/sites/{slug}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="framework">Framework Preset</Label>
              <Select
                id="framework"
                value={framework}
                onChange={(e) => handleFrameworkChange(e.target.value as FrameworkType)}
              >
                {Object.values(FRAMEWORK_PRESETS).map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="outputDir">Publish Directory</Label>
              <Input
                id="outputDir"
                value={outputDirectory}
                onChange={(e) => setOutputDirectory(e.target.value)}
                placeholder=". or dist or build"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nodeVersion">Node Runtime (for source builds)</Label>
              <Select
                id="nodeVersion"
                value={nodeVersion}
                onChange={(e) => setNodeVersion(e.target.value as "18" | "20" | "22" | "24")}
              >
                <option value="20">Node 20 LTS</option>
                <option value="22">Node 22 LTS</option>
                <option value="24">Node 24</option>
                <option value="18">Node 18</option>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="installCmd">Install Command</Label>
              <Input
                id="installCmd"
                value={installCommand}
                onChange={(e) => setInstallCommand(e.target.value)}
                placeholder="Leave blank for pre-built static HTML"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="buildCmd">Build Command</Label>
              <Input
                id="buildCmd"
                value={buildCommand}
                onChange={(e) => setBuildCommand(e.target.value)}
                placeholder="Leave blank for pre-built static HTML"
              />
            </div>
          </div>

          {uploaded?.validation.intelligence ? (
            <div className="pt-2">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#f4ba4a]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Deploy Intelligence Readiness Report</span>
              </div>
              <DeployIntelligencePanel report={uploaded.validation.intelligence} />
            </div>
          ) : null}

          {deploying && deployStepLabel ? (
            <div className="rounded-xl border border-[#d49b4b]/35 bg-[#1b140d] p-3 text-xs text-[#edd19a]">
              <div className="flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#f4ba4a]" />
                <span>{deployStepLabel}</span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#2a2118]">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-[#d49b4b] to-[#f4ba4a]" />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" disabled={!uploaded || deploying}>
              {deploying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="h-4 w-4" />
              )}
              {deploying ? "Deploying..." : "Deploy Site"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
