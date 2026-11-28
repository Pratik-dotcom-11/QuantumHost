# Hosting Infrastructure & Provider Research

This document captures the technical evaluation conducted before rebuilding QuantumHost around drag-and-drop frontend hosting.

## Requirements

QuantumHost separates four planes cleanly:
1. **Control Plane**: Next.js App Router + Supabase PostgreSQL/Auth
2. **Build Execution**: Isolated ephemeral BullMQ worker (`worker/index.ts`)
3. **Artifact Storage**: Immutable object storage + signed source archive bucket
4. **Static Hosting & CDN Delivery**: Provider-independent adapter (`HostingProviderAdapter`)

## Evaluated Providers

| Option | Upload Mechanism | Built-in HTTPS & CDN | Custom Domains & SSL | Free Tier Limits | Suitability for QuantumHost |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Cloudflare Pages Direct Upload** (`cloudflare-pages`) | Upload JWT + SHA-256 base64 asset deduplication + `POST /pages/projects/{name}/deployments` manifest | Yes (`*.pages.dev`, global Anycast CDN, automatic HTTPS) | Supported via Pages custom domains | Unlimited sites/bandwidth, 500 builds/mo, max 20,000 files & 25 MiB per file | **Best External Static Edge Target**: No Git repo required; clean Direct Upload REST API works directly from extracted static build output. |
| **Cloudflare R2 + QuantumHost Edge / SaaS** (`s3` + `cloudflare-saas`) | S3 `PutObject` into versioned `<projectId>/<deploymentId>/` prefixes (`$0` egress) | Automatic HTTPS via Cloudflare proxy & Custom Hostnames | 100 free Custom Hostnames via Cloudflare for SaaS API | 10 GB storage, 1M Class A / 10M Class B ops/mo, $0 egress | **Best Object Store + Multi-Tenant Custom Domain Layer**: Immutable artifact history, instant database pointer rollback, zero egress fees. |
| **Supabase Storage + QuantumHost Edge** (`supabase` + `quantumhost-edge`) | Supabase Storage `deployments` / `uploads` buckets | Served via Vercel/Edge `/sites/[slug]` & `/d/[id]` routes | Wildcard `NEXT_PUBLIC_PLATFORM_DOMAIN` + custom domain header routing | 1 GB storage on Free tier | **Best Zero-Extra-Vendor Serverless Fallback**: Works immediately on Vercel with existing Supabase credentials without additional S3/Cloudflare setup. |
| **Local Filesystem** (`local`) | Disk directory `.quantumhost-storage` | Served by Next.js `/sites/[slug]` & `/d/[id]` | Localhost / single-host testing | Host disk | **Zero-Config Local Development**: Instant local development without cloud buckets. |

## Selected Architecture

QuantumHost implements a **provider-independent `HostingProviderAdapter` (`src/lib/deployments/hosting-adapter.ts`)** plus `StorageProviderType` (`local` | `s3` | `supabase`):
- Default zero-config runtime uses **`quantumhost-edge`** backed by Supabase Storage (on Vercel) or local filesystem (in dev), delivering real live URLs at `/sites/<slug>`, immutable previews at `/d/<deploymentId>`, and custom domain routing via `src/proxy.ts`.
- Configuring `S3_ENDPOINT` + `S3_*` upgrades storage seamlessly to **Cloudflare R2** (`ARTIFACT_STORAGE_PROVIDER=s3`).
- Configuring `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` + `HOSTING_PROVIDER=cloudflare-pages` activates **Cloudflare Pages Direct Upload** (`src/lib/hosting/cloudflare-pages.ts`) without changing any control-plane UI, database queries, or validation code.
- Configuring `CLOUDFLARE_ZONE_ID` activates **Cloudflare for SaaS** custom hostname SSL provisioning (`src/lib/hosting/cloudflare.ts`).
