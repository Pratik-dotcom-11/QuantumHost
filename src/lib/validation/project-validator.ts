import { FRAMEWORK_PRESETS, detectFrameworkFromPackageJson } from "@/lib/frameworks";
import {
  analyzeDeployReadiness,
  type DeployIntelligenceReport,
} from "@/lib/intelligence/deploy-analyzer";
import type { FrameworkType, UploadKind } from "@/types/database";

export interface ProjectValidationResult {
  valid: boolean;
  uploadKind: UploadKind;
  detectedFramework: FrameworkType;
  requiresBuild: boolean;
  recommendedConfig: {
    framework: FrameworkType;
    installCommand: string;
    buildCommand: string;
    outputDirectory: string;
  };
  detectedFiles: {
    hasIndexHtml: boolean;
    hasPackageJson: boolean;
    lockfile: "package-lock.json" | "yarn.lock" | "pnpm-lock.yaml" | null;
    hasViteConfig: boolean;
    hasPublicDir: boolean;
    hasSrcDir: boolean;
    hasDistOrBuildDir: boolean;
    entryHtmlPath: string | null;
  };
  errors: string[];
  warnings: string[];
  intelligence: DeployIntelligenceReport;
}

function decodeUtf8(bytes: Uint8Array | undefined): string | null {
  if (!bytes) return null;
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

/**
 * Inspects an extracted map of relative project paths -> bytes to determine
 * whether the upload is a pre-built static website, a buildable frontend source
 * project (Vite / React / Static HTML), or invalid / unsupported.
 */
export function validateUploadedProjectFiles(
  files: Map<string, Uint8Array>,
  configuredEnvKeys: string[] = []
): ProjectValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (files.size === 0) {
    const emptyIntelligence = analyzeDeployReadiness({
      framework: "static",
      installCommand: "",
      buildCommand: "",
      outputDirectory: ".",
      nodeVersion: "20",
      rootFiles: [],
      packageJsonRaw: null,
      configuredEnvKeys,
    });
    return {
      valid: false,
      uploadKind: "invalid",
      detectedFramework: "static",
      requiresBuild: false,
      recommendedConfig: {
        framework: "static",
        installCommand: "",
        buildCommand: "",
        outputDirectory: ".",
      },
      detectedFiles: {
        hasIndexHtml: false,
        hasPackageJson: false,
        lockfile: null,
        hasViteConfig: false,
        hasPublicDir: false,
        hasSrcDir: false,
        hasDistOrBuildDir: false,
        entryHtmlPath: null,
      },
      errors: ["Uploaded project is empty."],
      warnings: [],
      intelligence: emptyIntelligence,
    };
  }

  const allPaths = Array.from(files.keys());
  const lowerMap = new Map<string, string>();
  for (const p of allPaths) {
    lowerMap.set(p.toLowerCase(), p);
  }

  const rootFiles = allPaths.filter((p) => !p.includes("/"));
  const hasRootIndexHtml = lowerMap.has("index.html");
  const distIndex = lowerMap.get("dist/index.html");
  const buildIndex = lowerMap.get("build/index.html");
  const outIndex = lowerMap.get("out/index.html");

  const pkgKey = lowerMap.get("package.json");
  const pkgJsonRaw = decodeUtf8(pkgKey ? files.get(pkgKey) : undefined);

  const viteConfigKey =
    lowerMap.get("vite.config.ts") ||
    lowerMap.get("vite.config.js") ||
    lowerMap.get("vite.config.mjs") ||
    lowerMap.get("vite.config.mts");
  const viteConfigRaw = decodeUtf8(viteConfigKey ? files.get(viteConfigKey) : undefined);

  const nextConfigKey =
    lowerMap.get("next.config.ts") ||
    lowerMap.get("next.config.mjs") ||
    lowerMap.get("next.config.js");
  const nextConfigRaw = decodeUtf8(nextConfigKey ? files.get(nextConfigKey) : undefined);

  const envExampleKey = lowerMap.get(".env.example") || lowerMap.get(".env.sample");
  const envExampleRaw = decodeUtf8(envExampleKey ? files.get(envExampleKey) : undefined);

  const lockfile: "package-lock.json" | "yarn.lock" | "pnpm-lock.yaml" | null = lowerMap.has(
    "package-lock.json"
  )
    ? "package-lock.json"
    : lowerMap.has("pnpm-lock.yaml")
    ? "pnpm-lock.yaml"
    : lowerMap.has("yarn.lock")
    ? "yarn.lock"
    : null;

  const hasPublicDir = allPaths.some((p) => p.toLowerCase().startsWith("public/"));
  const hasSrcDir = allPaths.some((p) => p.toLowerCase().startsWith("src/"));
  const hasDistOrBuildDir = Boolean(distIndex || buildIndex || outIndex);

  let uploadKind: UploadKind = "invalid";
  let detectedFramework: FrameworkType = "static";
  let requiresBuild = false;
  let installCommand = "";
  let buildCommand = "";
  let outputDirectory = ".";
  let entryHtmlPath: string | null = hasRootIndexHtml
    ? lowerMap.get("index.html") ?? "index.html"
    : distIndex || buildIndex || outIndex || null;

  if (!pkgJsonRaw) {
    // No package.json -> evaluate as pre-built static HTML/CSS/JS site
    const rootHtmlFiles = rootFiles
      .filter((f) => /\.html?$/i.test(f))
      .sort((a, b) => a.localeCompare(b));

    if (hasRootIndexHtml) {
      uploadKind = "pre_built_static";
      detectedFramework = "static";
      requiresBuild = false;
      outputDirectory = ".";
    } else if (distIndex || buildIndex || outIndex) {
      uploadKind = "pre_built_static";
      detectedFramework = "static";
      requiresBuild = false;
      outputDirectory = distIndex ? "dist" : buildIndex ? "build" : "out";
      warnings.push(
        `No root index.html found; using "${outputDirectory}/index.html" as the publish directory.`
      );
    } else if (rootHtmlFiles.length > 0) {
      const preferredEntry =
        rootHtmlFiles.find((f) => /^(home|main|app|landing)\.html?$/i.test(f)) ||
        rootHtmlFiles[0]!;
      uploadKind = "pre_built_static";
      detectedFramework = "static";
      requiresBuild = false;
      outputDirectory = ".";
      entryHtmlPath = preferredEntry;
      warnings.push(
        `No index.html found; "${preferredEntry}" will be served as the site's root entry page (index.html).`
      );
    } else {
      uploadKind = "invalid";
      errors.push(
        "Missing index.html at project root (and no package.json found to build from source)."
      );
    }
  } else {
    // Has package.json -> parse and inspect dependencies & scripts
    let pkg: {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    } | null = null;

    try {
      pkg = JSON.parse(pkgJsonRaw);
    } catch {
      pkg = null;
    }

    if (!pkg) {
      uploadKind = "invalid";
      errors.push("package.json is not valid JSON.");
    } else {
      const preset = detectFrameworkFromPackageJson(pkgJsonRaw);
      detectedFramework = preset.id;
      const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      const hasBuildScript = Boolean(pkg.scripts?.build?.trim());

      // Check SSR frameworks outside static-hosting scope
      const isServerFramework =
        "express" in allDeps ||
        "fastify" in allDeps ||
        "hono" in allDeps ||
        "@remix-run/node" in allDeps ||
        "@sveltejs/adapter-node" in allDeps;

      if (preset.id === "nextjs") {
        const hasStaticExport = Boolean(
          nextConfigRaw && /output\s*:\s*['"`]export['"`]/.test(nextConfigRaw)
        );
        if (!hasStaticExport && !outIndex) {
          uploadKind = "invalid";
          errors.push(
            "Next.js SSR apps require a server runtime, which is outside QuantumHost static-hosting scope. Configure output: 'export' in next.config or upload static HTML / Vite / React builds."
          );
        } else {
          uploadKind = outIndex ? "pre_built_static" : "source_code";
          requiresBuild = !outIndex;
          installCommand = requiresBuild ? FRAMEWORK_PRESETS.nextjs.installCommand : "";
          buildCommand = requiresBuild ? FRAMEWORK_PRESETS.nextjs.buildCommand : "";
          outputDirectory = "out";
        }
      } else if (isServerFramework && !hasRootIndexHtml && !hasDistOrBuildDir) {
        uploadKind = "invalid";
        errors.push(
          "Server-side Node.js frameworks are outside QuantumHost static-hosting scope. Upload a static HTML site, Vite, or React build instead."
        );
      } else if (hasRootIndexHtml && !hasSrcDir && !hasBuildScript) {
        // Static bundle that happens to include a helper package.json
        uploadKind = "pre_built_static";
        detectedFramework = "static";
        requiresBuild = false;
        outputDirectory = ".";
      } else if (!hasBuildScript) {
        if (hasDistOrBuildDir) {
          uploadKind = "pre_built_static";
          requiresBuild = false;
          outputDirectory = distIndex ? "dist" : buildIndex ? "build" : "out";
          warnings.push(
            `package.json has no "build" script, deploying pre-built "${outputDirectory}" output directly.`
          );
        } else {
          uploadKind = "invalid";
          errors.push(
            'package.json is missing a "scripts.build" command (and no pre-built index.html was found).'
          );
        }
      } else {
        // Valid buildable source-code project (Vite / React / Astro / Custom)
        uploadKind = "source_code";
        requiresBuild = true;
        if (lockfile === "pnpm-lock.yaml") {
          installCommand = "pnpm install --frozen-lockfile";
        } else if (lockfile === "yarn.lock") {
          installCommand = "yarn install --frozen-lockfile";
        } else if (lockfile === "package-lock.json") {
          installCommand = "npm ci";
        } else {
          installCommand = "npm install";
          warnings.push(
            "No lockfile (package-lock.json / pnpm-lock.yaml / yarn.lock) found; falling back to `npm install`."
          );
        }
        buildCommand = preset.buildCommand || "npm run build";
        outputDirectory = preset.outputDirectory || "dist";
        entryHtmlPath = `${outputDirectory}/index.html`;
      }
    }
  }

  const intelligence = analyzeDeployReadiness({
    framework: detectedFramework,
    installCommand,
    buildCommand,
    outputDirectory,
    nodeVersion: "20",
    rootFiles,
    packageJsonRaw: pkgJsonRaw,
    nextConfigRaw,
    viteConfigRaw,
    envExampleRaw,
    configuredEnvKeys,
  });

  if (uploadKind !== "invalid") {
    for (const f of intelligence.findings) {
      if (f.severity === "warning") warnings.push(`${f.title}: ${f.detail}`);
    }
  }

  return {
    valid: errors.length === 0 && uploadKind !== "invalid",
    uploadKind,
    detectedFramework,
    requiresBuild,
    recommendedConfig: {
      framework: detectedFramework,
      installCommand,
      buildCommand,
      outputDirectory,
    },
    detectedFiles: {
      hasIndexHtml: Boolean(entryHtmlPath),
      hasPackageJson: Boolean(pkgJsonRaw),
      lockfile,
      hasViteConfig: Boolean(viteConfigKey),
      hasPublicDir,
      hasSrcDir,
      hasDistOrBuildDir,
      entryHtmlPath,
    },
    errors,
    warnings: Array.from(new Set(warnings)),
    intelligence,
  };
}
