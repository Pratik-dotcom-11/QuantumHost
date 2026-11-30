import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { decryptSecret } from "@/lib/crypto";
import { resolveHostingProviderAdapter } from "@/lib/deployments/hosting-adapter";
import { assertDeploymentTransition } from "@/lib/deployments/lifecycle";
import { getPublicEnv } from "@/lib/env";
import type { BuildJobPayload } from "@/lib/queue/bullmq";
import {
  downloadSourceArchive,
  uploadArtifactDirectory,
  uploadArtifactMap,
} from "@/lib/storage/artifacts";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractZipBufferToDirectory, extractZipBufferToMap } from "@/lib/uploads/archive";
import { validateUploadedProjectFiles } from "@/lib/validation/project-validator";
import type { DeploymentStatus, StorageProviderType } from "@/types/database";

export type LogStage =
  | "queue"
  | "validate"
  | "init"
  | "install"
  | "build"
  | "upload"
  | "deploy"
  | "verify"
  | "system";

export type LogLevel = "info" | "warn" | "error" | "debug" | "system";

export function resolveSafeSubdir(baseDir: string, relativeDir: string): string {
  const cleaned = relativeDir.trim() || ".";
  const resolved = path.resolve(baseDir, cleaned);
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    throw new Error(`Invalid directory path "${relativeDir}" escapes workspace.`);
  }
  return resolved;
}

interface PendingLogRow {
  deployment_id: string;
  project_id: string;
  user_id: string;
  seq: number;
  level: LogLevel;
  stage: LogStage;
  message: string;
}

export class SerializedLogWriter {
  private seq = 10;
  private buffer: PendingLogRow[] = [];
  private queue: Promise<void> = Promise.resolve();
  private readonly admin = createAdminClient();

  constructor(
    private readonly deploymentId: string,
    private readonly projectId: string,
    private readonly userId: string
  ) {}

  log(stage: LogStage, level: LogLevel, message: string): Promise<void> {
    const trimmed = message.trimEnd();
    if (!trimmed) return Promise.resolve();

    this.seq += 1;
    this.buffer.push({
      deployment_id: this.deploymentId,
      project_id: this.projectId,
      user_id: this.userId,
      seq: this.seq,
      level,
      stage,
      message: trimmed.slice(0, 4000),
    });

    if (this.buffer.length >= 25) {
      return this.flush();
    }
    return this.queue;
  }

  async flush(): Promise<void> {
    if (this.buffer.length === 0) {
      await this.queue;
      return;
    }

    const batch = this.buffer.splice(0, this.buffer.length);
    this.queue = this.queue
      .then(async () => {
        await this.admin.from("deployment_logs").insert(batch);
      })
      .catch(() => {
        // Keep logging pipeline resilient
      });

    await this.queue;
  }
}

export class BuildCancelledError extends Error {
  constructor() {
    super("Deployment was cancelled by user.");
    this.name = "BuildCancelledError";
  }
}

export class DeterministicBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeterministicBuildError";
  }
}

export async function runIsolatedCommand(params: {
  command: string;
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
  onLine: (line: string, isError: boolean) => Promise<void>;
  redactTokens?: string[];
  maxLogLines?: number;
}): Promise<void> {
  const sanitize = (text: string) => {
    let out = text;
    for (const token of params.redactTokens ?? []) {
      if (token && token.length > 4) {
        out = out.split(token).join("[REDACTED]");
      }
    }
    return out;
  };

  let lineCount = 0;
  const maxLines = params.maxLogLines ?? 2500;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let timedOut = false;

    const child = spawn(params.command, [], {
      cwd: params.cwd,
      shell: true,
      detached: process.platform !== "win32",
      env: params.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const pendingLogs: Promise<void>[] = [];
    const finishWithError = async (err: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      await Promise.allSettled(pendingLogs);
      reject(err);
    };

    const killProcessTree = () => {
      if (process.platform === "win32" && child.pid) {
        const killer = spawn("taskkill", ["/pid", String(child.pid), "/f", "/t"], {
          stdio: "ignore",
        });
        killer.on("error", () => undefined);
        killer.unref();
      } else if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          // Fall back to direct child kill below
        }
      }
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore if already exited
      }
      child.stdout?.destroy();
      child.stderr?.destroy();
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree();
      void finishWithError(new Error(`Build step timed out after ${params.timeoutMs}ms.`));
    }, params.timeoutMs);

    const handleChunk = (chunk: Buffer, isError: boolean) => {
      const lines = chunk.toString("utf8").split(/\r?\n/);
      for (const raw of lines) {
        if (!raw.trim()) continue;
        lineCount += 1;
        if (lineCount <= maxLines) {
          pendingLogs.push(params.onLine(sanitize(raw), isError));
        }
      }
    };

    child.stdout?.on("data", (buf: Buffer) => handleChunk(buf, false));
    child.stderr?.on("data", (buf: Buffer) => handleChunk(buf, true));

    child.on("error", (err) => {
      void finishWithError(err);
    });

    child.on("close", async (code) => {
      if (settled) return;
      clearTimeout(timer);
      await Promise.allSettled(pendingLogs);
      if (settled) return;
      settled = true;
      if (timedOut) {
        reject(new Error(`Build step timed out after ${params.timeoutMs}ms.`));
        return;
      }
      if (code !== 0) {
        reject(new DeterministicBuildError(`Command "${params.command}" exited with code ${code}.`));
        return;
      }
      resolve();
    });
  });
}

function buildDockerCommand(params: {
  stage: "install" | "build";
  workDir: string;
  nodeVersion: string;
  innerCommand: string;
  cpus: string;
  memory: string;
}): string {
  const image = `node:${params.nodeVersion}-alpine`;
  const mountPath = path.resolve(params.workDir);
  const networkFlag = params.stage === "build" ? "--network=none" : "--network=bridge";
  const escapedInner = params.innerCommand.replace(/'/g, "'\\''");

  return [
    "docker run --rm",
    networkFlag,
    `--cpus=${params.cpus}`,
    `--memory=${params.memory}`,
    "--pids-limit=256",
    "--security-opt=no-new-privileges",
    `-v "${mountPath}:/workspace"`,
    "-w /workspace",
    image,
    `sh -lc '${escapedInner}'`,
  ].join(" ");
}

export interface BuildExecutionResult {
  status: "ready";
  previewUrl: string;
  productionUrl: string | null;
  artifactKey: string;
  sizeBytes: number;
  fileCount: number;
  durationMs: number;
}

export interface BuildRunnerOptions {
  /** Override source directory in automated tests */
  localSourceOverrideDir?: string;
  /** Enforces live HTTP GET verification against verifyUrl */
  strictHttpVerify?: boolean;
}

async function createStateTransitioner(deploymentId: string) {
  const admin = createAdminClient();
  let currentStatus: DeploymentStatus = "queued";

  return async function transition(next: DeploymentStatus, extraFields?: Record<string, unknown>) {
    assertDeploymentTransition(currentStatus, next);
    const { data: updated } = await admin
      .from("deployments")
      .update({ status: next, ...extraFields })
      .eq("id", deploymentId)
      .neq("status", "cancelled")
      .select("status")
      .maybeSingle();

    if (!updated) {
      const { data: latest } = await admin
        .from("deployments")
        .select("status")
        .eq("id", deploymentId)
        .maybeSingle();
      if (latest?.status === "cancelled") {
        throw new BuildCancelledError();
      }
    }

    currentStatus = next;
  };
}

/**
 * Safe serverless-compatible deployment path strictly for pre-built static HTML/CSS/JS
 * archives. Executes zero user code and processes static asset extraction in memory.
 */
export async function executeStaticPrebuiltDeployment(
  payload: BuildJobPayload,
  options: {
    strictHttpVerify?: boolean;
    appUrlOverride?: string;
    allowPrebuiltSubdirFallback?: boolean;
  } = {}
): Promise<BuildExecutionResult> {
  const startedAt = Date.now();
  const admin = createAdminClient();
  const { deploymentId, projectId, userId, environment } = payload;
  const logger = new SerializedLogWriter(deploymentId, projectId, userId);
  const transition = await createStateTransitioner(deploymentId);
  const maxOutputBytes = Number(process.env.BUILD_MAX_OUTPUT_BYTES || 52_428_800);

  try {
    await transition("validating", { started_at: new Date().toISOString() });
    await logger.log("validate", "system", "Validating pre-built static archive...");

    const [{ data: project, error: projErr }, { data: deployment }] = await Promise.all([
      admin.from("projects").select("*").eq("id", projectId).eq("user_id", userId).single(),
      admin.from("deployments").select("upload_id").eq("id", deploymentId).single(),
    ]);

    if (projErr || !project) {
      throw new DeterministicBuildError("Project configuration not found or unauthorized.");
    }
    if (!deployment?.upload_id) {
      throw new DeterministicBuildError("No uploaded archive is linked to this deployment.");
    }

    const { data: uploadRow, error: uploadErr } = await admin
      .from("project_uploads")
      .select("*")
      .eq("id", deployment.upload_id)
      .eq("user_id", userId)
      .single();

    if (uploadErr || !uploadRow) {
      throw new DeterministicBuildError("Uploaded source archive metadata was not found.");
    }

    const zipBytes = await downloadSourceArchive(
      uploadRow.storage_provider as StorageProviderType,
      uploadRow.storage_key
    );
    const extracted = extractZipBufferToMap(zipBytes);
    const validation = validateUploadedProjectFiles(extracted.files);

    const hasPrebuiltSubdir =
      options.allowPrebuiltSubdirFallback &&
      validation.valid &&
      validation.detectedFiles.hasDistOrBuildDir;

    if (!validation.valid || (validation.uploadKind !== "pre_built_static" && !hasPrebuiltSubdir)) {
      throw new DeterministicBuildError(
        validation.errors[0] ||
          "This project requires a source build step and must run in an isolated build worker."
      );
    }

    await logger.log(
      "validate",
      "info",
      hasPrebuiltSubdir
        ? `Found pre-built output inside "${project.output_directory}" (${extracted.fileCount} total files); deploying without build worker.`
        : `Validated static bundle (${extracted.fileCount} files, entry: ${validation.detectedFiles.entryHtmlPath}).`
    );

    await transition("initializing");
    await logger.log("init", "system", "Preparing static asset tree (no build script required).");

    let resolvedOutDir = ".";
    if (hasPrebuiltSubdir) {
      const lowerKeys = new Set(Array.from(extracted.files.keys()).map((k) => k.toLowerCase()));
      const preferredOut = project.output_directory?.replace(/^\/+|\/+$/g, "");
      if (preferredOut && lowerKeys.has(`${preferredOut.toLowerCase()}/index.html`)) {
        resolvedOutDir = preferredOut;
      } else if (lowerKeys.has("dist/index.html")) {
        resolvedOutDir = "dist";
      } else if (lowerKeys.has("build/index.html")) {
        resolvedOutDir = "build";
      } else if (lowerKeys.has("out/index.html")) {
        resolvedOutDir = "out";
      }
    } else {
      resolvedOutDir =
        project.output_directory && project.output_directory !== "."
          ? project.output_directory.replace(/^\/+|\/+$/g, "")
          : validation.recommendedConfig.outputDirectory !== "."
          ? validation.recommendedConfig.outputDirectory.replace(/^\/+|\/+$/g, "")
          : ".";
    }

    const outPrefix = resolvedOutDir !== "." ? `${resolvedOutDir}/` : "";
    const outPrefixLower = outPrefix.toLowerCase();

    const publishFiles = new Map<string, Uint8Array>();
    for (const [relPath, content] of extracted.files.entries()) {
      if (outPrefix) {
        if (relPath.toLowerCase().startsWith(outPrefixLower)) {
          publishFiles.set(relPath.slice(outPrefix.length), content);
        }
      } else {
        publishFiles.set(relPath, content);
      }
    }

    // Ensure root index.html exists for hosting entry serving (supports single custom HTML filenames like landing.html)
    if (!publishFiles.has("index.html")) {
      const caseMatch = Array.from(publishFiles.keys()).find((k) => k.toLowerCase() === "index.html");
      if (caseMatch) {
        publishFiles.set("index.html", publishFiles.get(caseMatch)!);
      } else if (validation.detectedFiles.entryHtmlPath) {
        const entryCandidate = outPrefix && validation.detectedFiles.entryHtmlPath.toLowerCase().startsWith(outPrefixLower)
          ? validation.detectedFiles.entryHtmlPath.slice(outPrefix.length)
          : validation.detectedFiles.entryHtmlPath;
        const entryBytes = publishFiles.get(entryCandidate);
        if (entryBytes) {
          publishFiles.set("index.html", entryBytes);
        }
      }
    }

    if (publishFiles.size === 0) {
      throw new DeterministicBuildError(
        `Publish directory "${project.output_directory}" contains no deployable files.`
      );
    }

    await transition("uploading");
    const artifact = await uploadArtifactMap(projectId, deploymentId, publishFiles, maxOutputBytes);
    await logger.log(
      "upload",
      "info",
      `Uploaded ${artifact.fileCount} static files (${artifact.sizeBytes} bytes) to ${artifact.provider}.`
    );

    await transition("deploying");
    const adapter = resolveHostingProviderAdapter();
    const appUrl = options.appUrlOverride || getPublicEnv().appUrl;
    const activation = await adapter.activatePreview({
      deploymentId,
      projectId,
      projectSlug: project.slug,
      environment,
      storageProvider: artifact.provider,
      artifactKey: artifact.artifactKey,
      artifactSizeBytes: artifact.sizeBytes,
      appUrl,
    });
    await logger.log(
      "deploy",
      "info",
      `Registered static preview via ${adapter.name} -> ${activation.previewUrl}`
    );

    await transition("verifying");
    const verification = await adapter.verify({
      deploymentId,
      storageProvider: artifact.provider,
      artifactKey: artifact.artifactKey,
      verifyUrl: activation.verifyTargetUrl,
      strictHttp: options.strictHttpVerify,
    });
    await logger.log(
      "verify",
      "info",
      verification.httpChecked
        ? `Verified entry asset (${verification.entryPath}) & HTTP ${verification.httpStatus} in ${verification.latencyMs}ms.`
        : `Verified static entry asset (${verification.entryPath}) in ${artifact.provider}.`
    );

    const durationMs = Date.now() - startedAt;
    const nowIso = new Date().toISOString();
    await transition("ready", {
      build_duration_ms: durationMs,
      finished_at: nowIso,
      verified_at: nowIso,
    });

    const finalizeTasks: Promise<unknown>[] = [
      Promise.resolve(
        admin.from("resource_usage_events").insert([
          {
            user_id: userId,
            project_id: projectId,
            deployment_id: deploymentId,
            metric_type: "storage_bytes",
            value: artifact.sizeBytes,
            metadata: { provider: artifact.provider, fileCount: artifact.fileCount },
          },
        ])
      ),
    ];

    if (environment === "production") {
      finalizeTasks.push(
        adapter
          .promoteProduction({
            projectId,
            projectSlug: project.slug,
            deploymentId,
            appUrl,
          })
          .then((promoted) =>
            logger.log(
              "deploy",
              "info",
              `Promoted production deployment ${promoted.activeDeploymentId} (${promoted.productionUrl}).`
            )
          )
      );
    }

    await Promise.all(finalizeTasks);
    await logger.log(
      "deploy",
      "system",
      `Static deployment READY in ${(durationMs / 1000).toFixed(2)}s.`
    );
    await logger.flush();

    return {
      status: "ready",
      previewUrl: activation.previewUrl,
      productionUrl: activation.productionUrl,
      artifactKey: artifact.artifactKey,
      sizeBytes: artifact.sizeBytes,
      fileCount: artifact.fileCount,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    if (err instanceof BuildCancelledError) {
      await logger.log("system", "warn", "Deployment cancelled by user.");
      await logger.flush();
      throw err;
    }
    const msg = err instanceof Error ? err.message : "Static deployment failed";
    await logger.log("deploy", "error", msg);
    await logger.flush();

    await admin
      .from("deployments")
      .update({
        status: "failed",
        error_summary: msg.slice(0, 500),
        build_duration_ms: durationMs,
        finished_at: new Date().toISOString(),
      })
      .eq("id", deploymentId);

    throw err;
  }
}

async function readDirectoryAsFileMap(dir: string, current = dir): Promise<Map<string, Uint8Array>> {
  const result = new Map<string, Uint8Array>();
  const entries = await fs.readdir(current, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules" || entry.isSymbolicLink()) continue;
    const abs = path.join(current, entry.name);
    if (entry.isDirectory()) {
      const sub = await readDirectoryAsFileMap(dir, abs);
      for (const [k, v] of sub.entries()) result.set(k, v);
    } else if (entry.isFile()) {
      const rel = path.relative(dir, abs).replace(/\\/g, "/");
      result.set(rel, new Uint8Array(await fs.readFile(abs)));
    }
  }
  return result;
}

/**
 * Full isolated worker execution lifecycle:
 * QUEUED -> VALIDATING -> INITIALIZING -> BUILDING -> UPLOADING -> DEPLOYING -> VERIFYING -> READY
 */
export async function executeDeploymentLifecycle(
  payload: BuildJobPayload,
  options: BuildRunnerOptions = {}
): Promise<BuildExecutionResult> {
  const startedAt = Date.now();
  const admin = createAdminClient();
  const { deploymentId, projectId, userId, environment } = payload;
  const logger = new SerializedLogWriter(deploymentId, projectId, userId);

  const workspaceDir = path.join(os.tmpdir(), "quantumhost-builds", deploymentId);
  const timeoutMs = Number(process.env.BUILD_TIMEOUT_MS || 180_000);
  const maxOutputBytes = Number(process.env.BUILD_MAX_OUTPUT_BYTES || 52_428_800);
  const useDocker = process.env.DOCKER_ISOLATION === "true";
  const dockerCpus = process.env.BUILD_DOCKER_CPUS?.trim() || "1.0";
  const dockerMemory = process.env.BUILD_DOCKER_MEMORY?.trim() || "1g";
  const redactTokens: string[] = [];

  const transition = await createStateTransitioner(deploymentId);

  try {
    // 1. VALIDATING
    await transition("validating", { started_at: new Date().toISOString() });
    await logger.log("validate", "system", "Retrieving uploaded source archive for validation...");

    const [{ data: project, error: projectErr }, { data: dep }] = await Promise.all([
      admin.from("projects").select("*").eq("id", projectId).eq("user_id", userId).single(),
      admin.from("deployments").select("upload_id").eq("id", deploymentId).single(),
    ]);

    if (projectErr || !project) {
      throw new DeterministicBuildError("Project configuration not found or unauthorized.");
    }

    await fs.mkdir(workspaceDir, { recursive: true });
    const sourceDir = path.join(workspaceDir, "source");

    if (options.localSourceOverrideDir) {
      await logger.log("validate", "info", "Loading local source snapshot into isolated sandbox...");
      await fs.cp(options.localSourceOverrideDir, sourceDir, { recursive: true });
      const fileMap = await readDirectoryAsFileMap(sourceDir);
      const validation = validateUploadedProjectFiles(fileMap);
      if (!validation.valid) {
        throw new DeterministicBuildError(validation.errors[0] || "Project validation failed.");
      }
      await logger.log(
        "validate",
        "info",
        `Validated ${validation.uploadKind} (${validation.detectedFramework}, ${fileMap.size} files).`
      );
    } else {
      if (!dep?.upload_id) {
        throw new DeterministicBuildError(
          "No uploaded source archive found for this deployment. Upload a ZIP or folder first."
        );
      }
      const { data: uploadRow, error: uploadErr } = await admin
        .from("project_uploads")
        .select("*")
        .eq("id", dep.upload_id)
        .eq("user_id", userId)
        .single();

      if (uploadErr || !uploadRow) {
        throw new DeterministicBuildError("Linked upload record not found.");
      }

      const zipBytes = await downloadSourceArchive(
        uploadRow.storage_provider as StorageProviderType,
        uploadRow.storage_key
      );
      const extracted = await extractZipBufferToDirectory(zipBytes, sourceDir);
      const validation = validateUploadedProjectFiles(extracted.files);
      if (!validation.valid) {
        throw new DeterministicBuildError(validation.errors[0] || "Project validation failed.");
      }
      await logger.log(
        "validate",
        "info",
        `Extracted & validated "${uploadRow.original_filename}" (${extracted.fileCount} files, kind=${validation.uploadKind}, framework=${validation.detectedFramework}).`
      );
    }

    // 2. INITIALIZING
    await transition("initializing");
    await logger.log(
      "init",
      "system",
      `Initialized isolated build sandbox (docker=${useDocker}, timeout=${timeoutMs}ms).`
    );

    const workDir = resolveSafeSubdir(sourceDir, project.root_directory);

    // Clean sanitized environment — excludes all control-plane secrets
    const minimalSysEnv: NodeJS.ProcessEnv = {
      PATH: process.env.PATH || "",
      HOME: workspaceDir,
      TEMP: os.tmpdir(),
      TMP: os.tmpdir(),
      SystemRoot: process.env.SystemRoot || "C:\\Windows",
      NODE_ENV: "production",
      CI: "true",
      NODE_OPTIONS: "--max-old-space-size=1024",
    };

    const { data: envRows } = await admin
      .from("project_env_vars")
      .select("key, encrypted_value, environment")
      .eq("project_id", projectId)
      .in("environment", [environment, "all"]);

    const buildEnv: NodeJS.ProcessEnv = { ...minimalSysEnv };
    for (const row of envRows ?? []) {
      try {
        const decrypted = decryptSecret(row.encrypted_value);
        buildEnv[row.key] = decrypted;
        redactTokens.push(decrypted);
      } catch {
        await logger.log("init", "warn", `Could not decrypt env var ${row.key}; skipping.`);
      }
    }

    // 3. BUILDING (Install + Build when commands are configured)
    if (project.install_command.trim() || project.build_command.trim()) {
      await transition("building");

      if (project.install_command.trim()) {
        await logger.log("install", "info", `Running install command: ${project.install_command}`);
        const installCmd = useDocker
          ? buildDockerCommand({
              stage: "install",
              workDir,
              nodeVersion: project.node_version,
              innerCommand: project.install_command,
              cpus: dockerCpus,
              memory: dockerMemory,
            })
          : project.install_command;

        await runIsolatedCommand({
          command: installCmd,
          cwd: workDir,
          env: buildEnv,
          timeoutMs,
          redactTokens,
          onLine: (line, isErr) => logger.log("install", isErr ? "warn" : "info", line),
        });
      }

      if (project.build_command.trim()) {
        await logger.log("build", "info", `Running build command: ${project.build_command}`);
        const buildCmd = useDocker
          ? buildDockerCommand({
              stage: "build",
              workDir,
              nodeVersion: project.node_version,
              innerCommand: project.build_command,
              cpus: dockerCpus,
              memory: dockerMemory,
            })
          : project.build_command;

        await runIsolatedCommand({
          command: buildCmd,
          cwd: workDir,
          env: buildEnv,
          timeoutMs,
          redactTokens,
          onLine: (line, isErr) => logger.log("build", isErr ? "warn" : "info", line),
        });
      }
    }

    // 4. UPLOADING
    await transition("uploading");
    const outDir = resolveSafeSubdir(workDir, project.output_directory);
    await logger.log(
      "upload",
      "info",
      `Validating and uploading build artifacts from "${project.output_directory}"...`
    );

    const artifact = await uploadArtifactDirectory(
      projectId,
      deploymentId,
      outDir,
      maxOutputBytes
    );
    await logger.log(
      "upload",
      "info",
      `Uploaded ${artifact.fileCount} files (${artifact.sizeBytes} bytes) to ${artifact.provider}.`
    );

    // 5. DEPLOYING
    await transition("deploying");
    const adapter = resolveHostingProviderAdapter();
    const { appUrl } = getPublicEnv();
    const activation = await adapter.activatePreview({
      deploymentId,
      projectId,
      projectSlug: project.slug,
      environment,
      storageProvider: artifact.provider as StorageProviderType,
      artifactKey: artifact.artifactKey,
      artifactSizeBytes: artifact.sizeBytes,
      appUrl,
    });
    await logger.log(
      "deploy",
      "info",
      `Registered immutable preview via ${adapter.name} -> ${activation.previewUrl}`
    );

    // 6. VERIFYING
    await transition("verifying");
    const verification = await adapter.verify({
      deploymentId,
      storageProvider: artifact.provider as StorageProviderType,
      artifactKey: artifact.artifactKey,
      verifyUrl: activation.verifyTargetUrl,
      strictHttp: options.strictHttpVerify,
    });
    await logger.log(
      "verify",
      "info",
      verification.httpChecked
        ? `Verified artifact entry (${verification.entryPath}) & HTTP ${verification.httpStatus} in ${verification.latencyMs}ms.`
        : `Verified immutable artifact entry (${verification.entryPath}) in ${artifact.provider}.`
    );

    // 7. READY
    const durationMs = Date.now() - startedAt;
    const nowIso = new Date().toISOString();
    await transition("ready", {
      build_duration_ms: durationMs,
      finished_at: nowIso,
      verified_at: nowIso,
    });

    if (environment === "production") {
      const promoted = await adapter.promoteProduction({
        projectId,
        projectSlug: project.slug,
        deploymentId,
        appUrl,
      });
      await logger.log(
        "deploy",
        "info",
        `Promoted production traffic to deployment ${promoted.activeDeploymentId} (${promoted.productionUrl}).`
      );
    }

    await admin.from("resource_usage_events").insert([
      {
        user_id: userId,
        project_id: projectId,
        deployment_id: deploymentId,
        metric_type: "build_seconds",
        value: Number((durationMs / 1000).toFixed(2)),
        metadata: { environment, framework: project.framework },
      },
      {
        user_id: userId,
        project_id: projectId,
        deployment_id: deploymentId,
        metric_type: "storage_bytes",
        value: artifact.sizeBytes,
        metadata: { provider: artifact.provider, fileCount: artifact.fileCount },
      },
    ]);

    await logger.log(
      "deploy",
      "system",
      `Deployment READY in ${(durationMs / 1000).toFixed(2)}s (${artifact.fileCount} files, ${artifact.sizeBytes} bytes via ${artifact.provider}).`
    );
    await logger.flush();

    return {
      status: "ready",
      previewUrl: activation.previewUrl,
      productionUrl: activation.productionUrl,
      artifactKey: artifact.artifactKey,
      sizeBytes: artifact.sizeBytes,
      fileCount: artifact.fileCount,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;

    if (err instanceof BuildCancelledError) {
      await logger.log("system", "warn", "Build aborted due to cancellation request.");
      await logger.flush();
      throw err;
    }

    const msg = err instanceof Error ? err.message : "Build worker failed";
    await logger.log("build", "error", msg);
    await logger.flush();

    await admin
      .from("deployments")
      .update({
        status: "failed",
        error_summary: msg.slice(0, 500),
        build_duration_ms: durationMs,
        finished_at: new Date().toISOString(),
      })
      .eq("id", deploymentId);

    throw err;
  } finally {
    await fs.rm(workspaceDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
