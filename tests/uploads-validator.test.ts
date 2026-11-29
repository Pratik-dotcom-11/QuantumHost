import { describe, expect, it } from "vitest";
import { zipSync } from "fflate";
import {
  buildZipBufferFromMap,
  extractZipBufferToMap,
  hasZipMagicBytes,
} from "../src/lib/uploads/archive";
import { validateUploadedProjectFiles } from "../src/lib/validation/project-validator";
import {
  buildCloudflarePagesAssetKey,
  normalizePagesProjectName,
} from "../src/lib/hosting/cloudflare-pages";

const enc = (s: string) => new TextEncoder().encode(s);

describe("Upload Archive & Project Validation Engine", () => {
  it("validates ZIP magic headers, strips single wrapper dirs, and extracts files cleanly", () => {
    const zipBytes = buildZipBufferFromMap(
      new Map([
        ["my-site/index.html", enc("<!doctype html><html><body><h1>QuantumHost</h1></body></html>")],
        ["my-site/assets/app.js", enc("console.log('ready');")],
        ["__MACOSX/._index.html", enc("ignored")],
      ])
    );

    expect(hasZipMagicBytes(zipBytes)).toBe(true);
    expect(hasZipMagicBytes(enc("not-a-zip"))).toBe(false);

    const extracted = extractZipBufferToMap(zipBytes);
    expect(extracted.strippedWrapperDir).toBe("my-site");
    expect(extracted.fileCount).toBe(2);
    expect(extracted.files.has("index.html")).toBe(true);
    expect(extracted.files.has("assets/app.js")).toBe(true);
  });

  it("blocks Zip-Slip traversal and enforces archive size / file-count guards", () => {
    const evilZip = zipSync({
      "../escape.txt": enc("pwned"),
    });
    expect(() => extractZipBufferToMap(evilZip)).toThrow(/Path traversal/i);

    const bigMap = new Map<string, Uint8Array>([
      ["index.html", enc("<html></html>")],
      ["bundle.js", new Uint8Array(2048)],
    ]);
    const bigZip = buildZipBufferFromMap(bigMap);

    expect(() =>
      extractZipBufferToMap(bigZip, { maxExtractedBytes: 1024 })
    ).toThrow(/exceeds .* limit/i);

    expect(() =>
      extractZipBufferToMap(bigZip, { maxFiles: 1 })
    ).toThrow(/too many files|exceeds .* files/i);
  });

  it("classifies pure HTML/CSS/JS bundles as pre_built_static with zero build required", () => {
    const files = new Map<string, Uint8Array>([
      ["index.html", enc("<html><head><link rel='stylesheet' href='styles.css'></head></html>")],
      ["styles.css", enc("body { background: #0b0907; }")],
      ["main.js", enc("console.log('static');")],
    ]);

    const result = validateUploadedProjectFiles(files);
    expect(result.valid).toBe(true);
    expect(result.uploadKind).toBe("pre_built_static");
    expect(result.detectedFramework).toBe("static");
    expect(result.requiresBuild).toBe(false);
    expect(result.recommendedConfig.outputDirectory).toBe(".");
  });

  it("accepts single custom-named HTML files (e.g. landing.html) as static sites", () => {
    const files = new Map<string, Uint8Array>([
      ["landing.html", enc("<!doctype html><html><body><h1>Landing</h1></body></html>")],
      ["styles.css", enc("body { color: #f7f3ec; }")],
    ]);

    const result = validateUploadedProjectFiles(files);
    expect(result.valid).toBe(true);
    expect(result.uploadKind).toBe("pre_built_static");
    expect(result.detectedFramework).toBe("static");
    expect(result.detectedFiles.hasIndexHtml).toBe(true);
    expect(result.detectedFiles.entryHtmlPath).toBe("landing.html");
  });

  it("detects Vite & React source projects with package manager lockfiles", () => {
    const viteFiles = new Map<string, Uint8Array>([
      [
        "package.json",
        enc(
          JSON.stringify({
            name: "vite-demo",
            scripts: { dev: "vite", build: "vite build" },
            dependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
            devDependencies: { vite: "^6.0.0" },
          })
        ),
      ],
      ["package-lock.json", enc("{}")],
      ["vite.config.ts", enc("export default {}")],
      ["src/main.tsx", enc("console.log('app');")],
      ["index.html", enc("<div id='root'></div>")],
    ]);

    const res = validateUploadedProjectFiles(viteFiles);
    expect(res.valid).toBe(true);
    expect(res.uploadKind).toBe("source_code");
    expect(res.detectedFramework).toBe("vite");
    expect(res.requiresBuild).toBe(true);
    expect(res.detectedFiles.lockfile).toBe("package-lock.json");
    expect(res.detectedFiles.hasViteConfig).toBe(true);
    expect(res.recommendedConfig.installCommand).toBe("npm ci");
    expect(res.recommendedConfig.buildCommand).toBe("npm run build");
    expect(res.recommendedConfig.outputDirectory).toBe("dist");
  });

  it("rejects empty archives, missing index.html, and SSR-only Next.js/Express apps cleanly", () => {
    const emptyRes = validateUploadedProjectFiles(new Map());
    expect(emptyRes.valid).toBe(false);
    expect(emptyRes.uploadKind).toBe("invalid");

    const noIndex = validateUploadedProjectFiles(new Map([["styles.css", enc("body{}")]]));
    expect(noIndex.valid).toBe(false);
    expect(noIndex.errors[0]).toMatch(/Missing index\.html/i);

    const nextSsr = validateUploadedProjectFiles(
      new Map([
        [
          "package.json",
          enc(
            JSON.stringify({
              scripts: { build: "next build" },
              dependencies: { next: "15.0.0", react: "19.0.0" },
            })
          ),
        ],
        ["next.config.ts", enc("export default { reactStrictMode: true };")],
      ])
    );
    expect(nextSsr.valid).toBe(false);
    expect(nextSsr.uploadKind).toBe("invalid");
    expect(nextSsr.errors[0]).toMatch(/static-hosting scope/i);
  });

  it("generates deterministic Cloudflare Pages Direct Upload project names and asset keys", () => {
    expect(normalizePagesProjectName("My_Awesome.Site!", "qh")).toBe("qh-my-awesome-site");
    const hash1 = buildCloudflarePagesAssetKey("/index.html", enc("<h1>Hello</h1>"));
    const hash2 = buildCloudflarePagesAssetKey("/index.html", enc("<h1>Hello</h1>"));
    const hash3 = buildCloudflarePagesAssetKey("/app.js", enc("<h1>Hello</h1>"));

    expect(hash1).toHaveLength(32);
    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hash3);
  });
});
