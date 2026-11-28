# Known Limitations & Operational Constraints

This document transparently lists current architectural boundaries and provider prerequisites.

1. **Google OAuth Requires Supabase Provider Activation**:
   - The application implements full Google OAuth UI, server readiness checks (`/api/auth/google/check`), and PKCE `/auth/callback` handling, but Supabase projects have Google OAuth disabled by default until you supply Google Cloud Console OAuth credentials in **Supabase Dashboard → Authentication → Providers → Google**. Until enabled, users can sign in with Email/Password or follow the interactive Google OAuth setup dialog shown in `/login` and `/register`.

2. **Database Migration Execution**:
   - Schema changes live in [`supabase/migrations/202611280007_rebuild_upload_platform.sql`](../supabase/migrations/202611280007_rebuild_upload_platform.sql). Ensure this migration is applied to your Supabase project so `project_uploads`, `deployments.upload_id`, `deployments.source_label`, the `validating` status constraint, and the `uploads` storage bucket exist.

3. **Static & Client-Rendered Scope vs. Server-Side Rendering (SSR)**:
   - QuantumHost targets static HTML/CSS/JS websites and client-rendered SPA/static builds (`Vite`, `React`, `Astro` static output, `Next.js` with `output: 'export'`).
   - Frameworks requiring a persistent Node.js server runtime (`Next.js` SSR/Server Actions, `Express`, `Fastify`, `@remix-run/node`) are explicitly rejected during validation with an explanatory message.

4. **Source-Code Framework Builds Require a Running Worker**:
   - Pure **pre-built static HTML/CSS/JS** uploads publish directly on deploy with zero build runner needed (works serverless on Vercel + Supabase Storage).
   - **Source-code uploads** (`Vite` / `React` source requiring `npm ci` + `npm run build`) require an active Redis instance (`REDIS_URL`) and the isolated BullMQ worker (`npm run worker:dev`) — serverless HTTP routes intentionally refuse to run untrusted package installs or builds on the web server.

5. **Browser Folder Upload Support**:
   - Dragging a folder uses Chromium/Firefox/Safari `webkitGetAsEntry()` or `<input webkitdirectory>`. Some mobile or locked-down browsers omit directory entries; QuantumHost automatically highlights `.zip` file upload alongside folder selection as a universal fallback.

6. **Cloudflare Pages & Custom Hostname Prerequisites**:
   - Using `HOSTING_PROVIDER=cloudflare-pages` requires `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with `Cloudflare Pages: Edit`. Direct Upload imposes Cloudflare's 25 MiB single-file limit and 20,000 files-per-deployment limit.
   - Cloudflare for SaaS custom domain TLS automation requires an active domain zone on Cloudflare (`CLOUDFLARE_ZONE_ID`).

7. **Bandwidth Telemetry Methodology**:
   - `/sites/[slug]` accurately meters every origin-served response byte into `resource_usage_events`. When an external CDN layer caches static responses at the edge, CDN-only cache hits are not double-counted into origin metrics.
