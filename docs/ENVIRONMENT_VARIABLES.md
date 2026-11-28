# Environment Variables Reference

Copy `.env.example` to `.env.local` for local development or configure these in Vercel / your container runtime.

## Required Core Variables

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public | Supabase anon/publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server Only** | Required for admin artifact/upload storage access, `DELETE /api/profile`, worker DB updates, and cron probes. Never prefix with `NEXT_PUBLIC_`. |
| `ENCRYPTION_MASTER_KEY` | **Server Only** | 64-char hex (32-byte) AES-256-GCM key used to encrypt project env vars and user AI API keys (`src/lib/crypto.ts`). |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical control-plane origin (`http://localhost:3000` locally; auto-resolves `VERCEL_PROJECT_PRODUCTION_URL` / request headers on Vercel). |

## Storage & Hosting Infrastructure

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `ARTIFACT_STORAGE_PROVIDER` | Server Only | `"local"`, `"s3"` (Cloudflare R2 / AWS S3), or `"supabase"`. Auto-detects `s3` if configured, `supabase` on Vercel, else `local`. |
| `LOCAL_STORAGE_DIR` | Server Only | Directory path for `"local"` storage mode (default `.quantumhost-storage`). |
| `S3_ENDPOINT` | Server Only | R2 endpoint (`https://<account_id>.r2.cloudflarestorage.com`) or S3 endpoint. |
| `S3_REGION` | Server Only | Bucket region (`auto` for Cloudflare R2). |
| `S3_BUCKET` | Server Only | Bucket name storing build artifacts & `_uploads/`. |
| `S3_ACCESS_KEY_ID` | Server Only | R2 / S3 access key ID. |
| `S3_SECRET_ACCESS_KEY` | Server Only | R2 / S3 secret access key. |
| `HOSTING_PROVIDER` | Server Only | `"quantumhost-edge"` (default), `"cloudflare-saas"`, or `"cloudflare-pages"`. |
| `NEXT_PUBLIC_PLATFORM_DOMAIN` | Public | Optional wildcard domain (e.g. `quantumhost.app`) enabling `<slug>.quantumhost.app`. |
| `CLOUDFLARE_API_TOKEN` | Server Only | Cloudflare API token (`Pages: Edit` for Direct Upload, `SSL and Certificates: Edit` for Custom Hostnames). |
| `CLOUDFLARE_ACCOUNT_ID` | Server Only | Cloudflare account ID for Pages Direct Upload & R2. |
| `CLOUDFLARE_PAGES_PROJECT_PREFIX` | Server Only | Optional prefix for Cloudflare Pages project names (default `qh`). |
| `CLOUDFLARE_ZONE_ID` | Server Only | Cloudflare Zone ID for Cloudflare for SaaS custom hostnames. |
| `CLOUDFLARE_CUSTOM_ORIGIN_DOMAIN` | Server Only | Fallback CNAME target when wildcard subdomains are not enabled. |

## Build Worker, Monitoring & AI Diagnostics

| Variable | Visibility | Purpose |
| :--- | :--- | :--- |
| `REDIS_URL` | Server Only | Redis URL for BullMQ source-build queue (`redis://127.0.0.1:6379`). Not required for pre-built static HTML/CSS/JS uploads. |
| `BUILD_TIMEOUT_MS` | Server Only | Maximum worker build duration in ms (default `180000`). |
| `BUILD_MAX_OUTPUT_BYTES` | Server Only | Maximum build artifact bundle size in bytes (default `52428800` = 50 MiB). |
| `DOCKER_ISOLATION` | Server Only | Set `"true"` on Docker hosts to isolate source builds inside `--network=none` containers. |
| `CRON_SECRET` | Server Only | Bearer secret protecting `/api/monitoring/cron`. |
| `AI_PROVIDER` | Server Only | Default AI provider (`"gemini"`, `"openai"`, `"anthropic"`, `"openai_compatible"`). |
| `AI_MODEL` | Server Only | Default model (e.g., `gemini-2.5-flash`). |
| `AI_API_KEY` | Server Only | Optional server fallback AI API key. Users can also store BYOK keys encrypted in `ai_configurations`. |
| `AI_BASE_URL` | Server Only | Custom base URL for `openai_compatible` endpoints. |

> **Note on Google OAuth:** Google OAuth Client ID and Client Secret are configured directly inside the Supabase Auth Dashboard (`Authentication -> Providers -> Google`), never stored in frontend `.env` variables.
