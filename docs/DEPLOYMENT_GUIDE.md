# QuantumHost Deployment Guide

This guide explains how to deploy QuantumHost itself (control plane, Supabase schema, Google OAuth, and optional isolated build workers).

## 1. Apply Supabase Migrations

Apply migrations in `supabase/migrations/` (including `202611280007_rebuild_upload_platform.sql`) via Supabase SQL Editor or Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

## 2. Enable Google Authentication in Supabase

1. Open **Google Cloud Console** → **APIs & Services** → **Credentials** → **Create OAuth Client ID (Web Application)**.
2. Set **Authorized Redirect URI** to:
   `https://<your-supabase-ref>.supabase.co/auth/v1/callback`
3. Open **Supabase Dashboard** → **Authentication** → **Providers** → **Google**, toggle **Enable Sign in with Google**, and paste your Google Client ID and Client Secret.
4. Under **Authentication** → **URL Configuration**, add:
   - Site URL: `https://<your-app-domain>` (or `http://localhost:3000` locally)
   - Redirect URLs: `https://<your-app-domain>/auth/callback` and `http://localhost:3000/auth/callback`

## 3. Deploy Control Plane (Vercel / Node.js)

Configure all required environment variables from `docs/ENVIRONMENT_VARIABLES.md` (especially `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`).

Build & start:

```bash
npm run build
npm start
```

- On Vercel, `ARTIFACT_STORAGE_PROVIDER` automatically resolves to `s3` (when R2/S3 vars are set) or `supabase` (using Supabase Storage `deployments` and `uploads` buckets).
- Pre-built static HTML/CSS/JS uploads work out of the box with no external worker required.

## 4. Deploy Isolated Build Worker (Optional for Source-Code Builds)

To compile Vite/React source uploads (`npm install` + `npm run build`), run Redis + `worker/index.ts` on a Docker/Linux VM:

```bash
docker run -d --name quantumhost-redis -p 6379:6379 redis:7-alpine
npm run worker:start
```

Enable `DOCKER_ISOLATION=true` on Linux hosts with Docker available so each build executes inside an ephemeral `--network=none` container with CPU/RAM quotas.

## 5. Optional Cloudflare Pages Direct Upload / Custom Hostnames

Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` plus:
- `HOSTING_PROVIDER=cloudflare-pages` to publish directly to Cloudflare Pages endpoints.
- `CLOUDFLARE_ZONE_ID` (and optional `HOSTING_PROVIDER=cloudflare-saas`) to issue Cloudflare Custom Hostnames with automated SSL certificates.
