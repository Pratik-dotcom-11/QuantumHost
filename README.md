# QuantumHost — Deploy Beyond Limits

Frontend hosting and deployment platform with Netlify-inspired drag-and-drop project/ZIP deployment, Google Authentication (Supabase Auth + RLS), isolated framework builds, immutable artifact storage, custom domain TLS verification, availability monitoring, metered resource usage, and AI deployment diagnostics.

## Core Platform Capabilities

1. **Control Plane (`src/app`, `src/proxy.ts`)**:
   - **Next.js 16 App Router + `src/proxy.ts`**: Edge host routing (`<slug>.<platformDomain>`, `<slug>-d-<id>.<platformDomain>`, custom domains), fast path-scoped auth boundary via `@supabase/ssr` (`getClaims()` / `getUser()`), and static public pages (`/`, `/pricing`, `/docs`).
   - **Google Authentication (`src/lib/auth/google-provider.ts`, `src/app/auth/callback/route.ts`)**: Sign in with Google OAuth via Supabase Auth + Email/Password fallback, server readiness probe (`/api/auth/google/check`), and safe relative redirect sanitization.
   - **Supabase PostgreSQL + RLS (`supabase/migrations/`)**: Multi-tenant schema isolated with Row Level Security across `profiles`, `projects`, `project_uploads`, `deployments`, `deployment_logs`, `project_env_vars`, `custom_domains`, `uptime_monitors`, `uptime_checks`, `resource_usage_events`, `ai_configurations`, and `ai_analyses`.

2. **Drag-and-Drop Folder & ZIP Deployment (`src/components/projects/drag-drop-deploy-zone.tsx`, `src/app/api/uploads/route.ts`)**:
   - Supports dragging/selecting a **folder** (`webkitdirectory` / recursive `DataTransferItem` scanning, packaged client-side with `fflate`) or uploading a **`.zip` archive** up to 50 MiB.
   - Automatic wrapper directory unwrapping (`site-dist/index.html` -> `index.html`), Zip-Slip path traversal protection, and zip-bomb bounds (`src/lib/uploads/archive.ts`).
   - Project classifier (`src/lib/validation/project-validator.ts`) separates `pre_built_static` sites (pure HTML/CSS/JS), `source_code` frontend frameworks (Vite, React, Astro, Next.js static export), and `invalid`/out-of-scope SSR workloads.

3. **Deployment Lifecycle & Build Isolation (`src/lib/deployments/lifecycle.ts`, `src/lib/worker/build-runner.ts`, `worker/index.ts`)**:
   - Enforces the 10-state machine: `queued` → `validating` → `initializing` → `building` → `uploading` → `deploying` → `verifying` → `ready` (or `failed` / `cancelled`).
   - **Pre-built static sites** validate and publish safely through object storage without executing user scripts, even when Redis/workers are offline.
   - **Source-code frameworks (Vite / React)** execute strictly inside isolated Redis/BullMQ worker sandboxes (`npm run worker:dev`, optional `DOCKER_ISOLATION=true`) — never inside Next.js web server routes.

4. **Hosting & Storage Adapters (`src/lib/deployments/hosting-adapter.ts`, `src/lib/storage/artifacts.ts`, `src/lib/hosting/cloudflare-pages.ts`)**:
   - **Storage**: Cloudflare R2 / AWS S3 (`ARTIFACT_STORAGE_PROVIDER=s3`), Supabase Storage (`supabase`), or local disk (`local`).
   - **Hosting**: `quantumhost-edge` (`/sites/<slug>`, `/d/<deploymentId>`, custom domain host routing), `cloudflare-saas` (Custom Hostnames + TLS), and `cloudflare-pages` Direct Upload API (`src/lib/hosting/cloudflare-pages.ts`).

5. **Five Product Differentiators**:
   - **Deploy Intelligence** (`/api/projects/[id]/analyze`, pre-upload & post-upload readiness reports)
   - **Deployment Timeline** (Chronological upload/build history + atomic verified rollbacks)
   - **Live Health Monitor** (`/monitoring`, SSRF-safe availability probing + sparkline history)
   - **Resource Transparency** (`/usage`, metered build seconds, artifact bytes, HTTP origin traffic)
   - **Deployment Copilot** (`/copilot`, provider-independent Gemini / OpenAI / Anthropic / custom diagnostics)

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Hosting Provider Research](docs/PROVIDER_RESEARCH.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Environment Variables](docs/ENVIRONMENT_VARIABLES.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- [Security Architecture](docs/SECURITY.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)

## Quick Start

```bash
npm install
cp .env.example .env.local
# Fill Supabase URL/keys, ENCRYPTION_MASTER_KEY, and optional Cloudflare / Redis settings
npm run dev
```

For full source-code builds (Vite / React uploads that require `npm run build`), also run Redis + the isolated worker:

```bash
docker run -d --name quantumhost-redis -p 6379:6379 redis:7-alpine
npm run worker:dev
```
