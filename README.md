<div align="center">

<img src="screenshots/hero-section.png" alt="QuantumHost — Landing Page Hero Section" width="100%" />

<br />
<br />

# ⚡ QuantumHost

### **Deploy Beyond Limits.**

*An intuitive, upload-first frontend hosting and deployment platform that turns local project folders, HTML files, and ZIP archives into live websites with built-in deployment intelligence, real-time pipeline visibility, health monitoring, and AI error triage.*

<p>
  <a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5" /></a>
  <a href="https://supabase.com/"><img src="https://img.shields.io/badge/Supabase-Auth%20%26%20Postgres-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
  <a href="https://docs.bullmq.io/"><img src="https://img.shields.io/badge/BullMQ-Redis_Queue-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="BullMQ & Redis" /></a>
</p>

<p>
  <a href="https://github.com/Pratik-dotcom-11/QuantumHost"><img src="https://img.shields.io/badge/GitHub-QuantumHost-181717?style=flat-square&logo=github" alt="GitHub Repository" /></a>
  <img src="https://img.shields.io/badge/Auth-Email%20%26%20Password-f4ba4a?style=flat-square" alt="Email and Password Auth" />
  <img src="https://img.shields.io/badge/Hosting-Frontend%20%26%20Static-2a231b?style=flat-square" alt="Frontend and Static Hosting" />
</p>

[The Problem](#-the-problem) ·
[The Solution](#-the-solution) ·
[Key Features](#-key-features) ·
[How It Works](#-how-it-works) ·
[Getting Started](#-getting-started) ·
[Hackathon Pitch](#-why-quantumhost-deserves-attention)

</div>

---

## 📑 Table of Contents

1. [The Problem](#-the-problem)
2. [The Solution](#-the-solution)
3. [Key Features](#-key-features)
4. [Why Choose QuantumHost?](#-why-choose-quantumhost)
5. [QuantumHost vs. Traditional Workflows](#-quantumhost-vs-traditional-workflows)
6. [Application Preview](#-application-preview)
7. [How It Works](#-how-it-works)
8. [Technology Stack](#-technology-stack)
9. [Project Architecture](#-project-architecture)
10. [Getting Started](#-getting-started)
11. [Security and Privacy](#-security-and-privacy)
12. [Project Status and Roadmap](#-project-status-and-roadmap)
13. [Known Limitations](#-known-limitations)
14. [Why QuantumHost Deserves Attention](#-why-quantumhost-deserves-attention)
15. [Contributing](#-contributing)
16. [License and Acknowledgments](#-license-and-acknowledgments)
17. [Contact and Project Information](#-contact-and-project-information)

---

## 🔍 The Problem

Deploying a modern frontend website still introduces unnecessary friction—especially for students, beginner developers, freelancers, and builders shipping quick prototypes:

1. **Deployment feels intimidating for newcomers:** Moving from `index.html` or `npm run build` on a laptop to a live URL often requires navigating unfamiliar DevOps terminology and fragmented cloud consoles.
2. **Hosting setup requires infrastructure knowledge:** Configuring build commands, output directories, environment secrets, DNS records, and TLS status across separate screens invites avoidable errors.
3. **Mandatory Git workflows slow down quick launches:** Connecting repositories, authorizing OAuth apps, selecting branches, and debugging webhook permissions add steps when a developer simply wants to publish a folder or ZIP bundle.
4. **Build, hosting, and monitoring live in silos:** After shipping a site, developers often juggle separate tools to inspect deployment logs, check live uptime latency, or monitor storage and bandwidth consumption.
5. **Cryptic deployment failures leave developers stuck:** Generic exit codes (`Command exited with code 1`) rarely explain *why* a build or configuration failed to an inexperienced developer.
6. **Limited post-deploy visibility:** Many lightweight upload tools show a simple "deployed" badge without exposing lifecycle stages, verification checks, rollback history, or ongoing endpoint health.

Existing developer platforms handle CI/CD-driven production workflows very well. **QuantumHost** offers a complementary path: an **upload-first frontend deployment control plane** built around simplicity, transparency, and operational visibility from the first drag-and-drop.

---

## 💡 The Solution

QuantumHost pairs Netlify-inspired drag-and-drop simplicity with real pipeline telemetry and pre-deployment diagnostics—without requiring GitHub OAuth or repository webhooks.

```mermaid
flowchart TB
    A["1. Sign Up or Log In (Email & Password)"] --> B["2. Drop Folder, ZIP, or HTML (Signed Upload up to 50 MiB)"]
    B --> C["3. Validate & Inspect (Zip-Slip Guard + Framework Detection)"]
    C --> D["4. Configure Build (Commands, Output Dir, Encrypted Env)"]
    D --> E{"Pre-built Static or Source Build?"}
    E -- "Pre-built HTML / dist" --> F["Direct Object Storage Publish (No Worker Needed)"]
    E -- "Vite / React / Astro Source" --> G["Redis + BullMQ Worker (Isolated Build Sandbox)"]
    F --> H["5. Verify Entry & Serve Live (/sites/slug & /d/id)"]
    G --> H
    H --> I["6. Monitor, Meter & Diagnose (Timeline, Uptime, Usage, Copilot)"]
```

### The QuantumHost User Journey

1. **Create an account:** Register and verify via standard email and password (supports Gmail, Outlook, Yahoo, university, and business addresses—no social login required).
2. **Upload your frontend project:** Drag and drop a folder, pick HTML/CSS/JS files, or upload a `.zip` archive (up to 50 MiB, automatically excluding `node_modules` and `.git`).
3. **Inspect readiness automatically:** QuantumHost safely unwraps archives, classifies pre-built static sites vs. framework source builds, and runs **Deploy Intelligence** checks.
4. **Configure and deploy:** Review auto-populated install/build commands, publish directory, Node.js runtime (`18` / `20` / `22` / `24`), and encrypted environment variables.
5. **Track real progress:** Follow live pipeline stages (`queued → validating → initializing → building → uploading → deploying → verifying → ready`) and streaming logs.
6. **Go live and operate:** Open immutable preview URLs (`/d/<deploymentId>`), live production URLs (`/sites/<slug>` or custom domain), atomic rollbacks, uptime checks, usage telemetry, and AI diagnostics.

---

## ✨ Key Features

### Core Platform Features

| Capability | Implementation |
| :--- | :--- |
| **Email & Password Auth** | Registration, real email verification, login, forgot/reset password recovery, and session persistence via **Supabase Auth** (`@supabase/ssr`) + RLS-protected `profiles`. |
| **Folder, ZIP & HTML Uploads** | Client-side folder scanning + `fflate` compression (`node_modules` excluded), single/custom `.html` entry normalization, and direct Supabase signed uploads (`/api/uploads/presign` → `/api/uploads/complete`) bypassing 4.5 MB serverless limits up to **50 MiB**. |
| **Validation & Auto-Detection** | Inspects `package.json`, lockfiles (`npm`, `pnpm`, `yarn`), `vite.config.*`, and `next.config.*` to configure **Static HTML**, **Vite**, **React**, **Astro**, and **Next.js (`output: 'export'`)**, while rejecting SSR Node servers. |
| **Static & Worker Execution** | Pre-built static sites publish straight to object storage without Redis; source builds execute in isolated **BullMQ** workers (`worker/index.ts`) with optional Docker isolation (`DOCKER_ISOLATION=true`). |
| **Encrypted Env Variables** | Per-project variables (`production`, `preview`, `all`) encrypted with **AES-256-GCM** (`src/lib/crypto.ts`) and redacted automatically from worker build logs. |
| **Preview & Live Routing** | Immutable previews (`/d/<deploymentId>`), production routes (`/sites/<slug>`), subdomain rewriting (`src/proxy.ts`), and adapters for `quantumhost-edge`, `cloudflare-saas`, and `cloudflare-pages`. |
| **Custom Domains** | Live DNS `TXT` ownership + `CNAME` checks via `node:dns/promises`, TLS status tracking, and optional Cloudflare for SaaS custom hostname provisioning. |

---

### 🌟 QuantumHost Differentiators

#### 1. 🧠 Deploy Intelligence
- **What it does:** Statically analyzes uploaded files and project settings (`src/lib/intelligence/deploy-analyzer.ts`) before and after upload.
- **Problem it solves:** Catches missing `index.html`, framework mismatches, missing `scripts.build`, invalid output directories, missing lockfiles, non-exported Next.js SSR configs, native addons, and missing `.env.example` keys early.
- **Why it matters:** Developers get actionable readiness warnings—with one-click recommended config fixes—before triggering a failing build.

#### 2. ⏱️ Deployment Timeline
- **What it does:** Tracks every deployment across an enforced 10-state lifecycle (`queued` through `ready` / `failed` / `cancelled`) with a visual stage pipeline, progress bar, streaming logs, and one-click verified rollbacks.
- **Problem it solves:** Replaces opaque loading spinners with stage-by-stage visibility and lets teams revert production traffic atomically between immutable stored artifacts.
- **Why it matters:** Teams always see what stage is running and can recover cleanly in seconds without rebuilding.

#### 3. 💓 Live Health Monitor
- **What it does:** Automatically provisions endpoint monitors for projects and runs SSRF-safe HTTP/HTTPS probes (`src/lib/monitoring/prober.ts`), recording status codes, response latency, and check history.
- **Problem it solves:** Alerts developers if a live deployment returns non-2xx responses or latency spikes, with scheduled probe support via `/api/monitoring/cron`.
- **Why it matters:** Visibility continues after deployment completes—availability and latency stay inside the same dashboard.

#### 4. 📊 Resource Transparency
- **What it does:** Aggregates metered platform telemetry from `resource_usage_events` across artifact storage bytes, build duration seconds, origin HTTP requests, and served origin bandwidth.
- **Problem it solves:** Replaces placeholder analytics with real event-backed consumption tracking per project and deployment.
- **Why it matters:** Gives developers and evaluators clear visibility into hosting footprint and traffic.

#### 5. 🤖 Deployment Copilot
- **What it does:** Provider-independent AI assistant (`src/lib/ai/provider.ts`, `/copilot`, `/api/ai/diagnose`) supporting **Google Gemini**, **OpenAI**, **Anthropic Claude**, and OpenAI-compatible endpoints (BYOK encrypted with AES-256-GCM or server fallback key).
- **Problem it solves:** Reads failed deployment logs, project configs, and readiness findings to explain root causes and recommend concrete fixes in plain English.
- **Why it matters:** Helps beginner and experienced developers resolve build errors rapidly instead of deciphering raw logs alone.

---

## 🎯 Why Choose QuantumHost?

- **Zero GitHub dependency:** Deploy directly from any local folder, static `.html` file, or `.zip` bundle—no repository connection, OAuth consent, or webhooks required.
- **Beginner-friendly with real depth:** Smooth upload progress and plain-English diagnostics wrap a full PostgreSQL + RLS + object-storage + BullMQ pipeline.
- **Unified operational workspace:** Manage projects, deployments, encrypted env vars, custom domains, uptime monitoring, metered usage, and AI triage in one place.
- **Built for:** Students publishing web projects, beginner frontend developers, indie makers shipping landing pages or Vite/React SPAs, and freelancers handing off static client sites.

---

## ⚖️ QuantumHost vs. Traditional Workflows

> **QuantumHost focuses on combining an accessible upload-first workflow with deployment intelligence and operational visibility.**

| Dimension | QuantumHost | Git-Centric CI/CD (Vercel, Netlify, CF Pages) | Manual VPS / S3 CLI |
| :--- | :--- | :--- | :--- |
| **Primary Input** | Drag-and-drop folders, `.zip`, or `.html` files | Git push + webhooks (Netlify also offers manual drop) | Manual `scp` / CLI sync |
| **GitHub Required?** | **No** (email/password only) | Typically primary workflow | No |
| **Pre-Deploy Checks** | Built-in **Deploy Intelligence** analyzer | Build-time errors on CI runner | Manual |
| **Error Triage** | Built-in BYOK **Deployment Copilot** | Platform logs & docs | Manual debugging |
| **Health Monitoring** | Built-in SSRF-safe HTTP/latency probes | External monitoring usually added separately | External tools required |
| **Resource Metering** | Real per-deployment & origin traffic events | Platform quota dashboards | Cloud billing console |

---

## 🖼️ Application Preview

### Landing Page Hero (`/`)

<img src="screenshots/hero-section.png" alt="QuantumHost Landing Page Hero Section" width="100%" />

### Additional Application Views

Additional screen captures can be added to [`screenshots/`](screenshots/README.md) without changing document paths:

| View | Capture Path | Summary |
| :--- | :--- | :--- |
| **Authentication** | `screenshots/auth.png` *(Pending capture)* | Email/password login, registration, email verification, and reset flow. |
| **Dashboard** | `screenshots/dashboard.png` *(Pending capture)* | Active projects, recent deployments, domains, and health summary. |
| **Upload & Validation** | `screenshots/upload-zone.png` *(Pending capture)* | Folder/ZIP/HTML dropzone, live upload bar, and Deploy Intelligence report. |
| **Deployment Timeline** | `screenshots/deployment-timeline.png` *(Pending capture)* | Live pipeline progress bar, logs terminal, preview/live URLs, and rollback. |
| **Health Monitor** | `screenshots/monitoring.png` *(Pending capture)* | Live HTTP uptime probes, latency history, and availability status. |
| **Copilot & Usage** | `screenshots/copilot.png` *(Pending capture)* | AI build failure diagnosis and metered storage/bandwidth telemetry. |

---

## ⚙️ How It Works

```mermaid
sequenceDiagram
    actor User
    participant UI as Web UI
    participant Auth as Supabase Auth
    participant API as Next.js API
    participant Store as Object Storage
    participant DB as Postgres (RLS)
    participant Worker as BullMQ Worker

    User->>Auth: Sign up / Login (Email + Password)
    Auth-->>User: Verified Cookie Session
    User->>UI: Drop Folder, ZIP, or HTML
    UI->>API: POST /api/uploads/presign
    API-->>UI: Signed Upload URL (or multipart)
    UI->>Store: Direct Upload (up to 50 MiB, live progress)
    UI->>API: POST /api/uploads/complete
    API->>Store: Download & Extract (Zip-Slip Guard)
    API->>DB: Save project_uploads & Analysis
    User->>API: POST /api/deployments
    alt Pre-built Static HTML / dist
        API->>Store: Concurrent Static File Upload
        API->>Store: Verify index.html & Preview Route
        API->>DB: Set ready & Update published_routes
    else Source Build (Vite / React / Astro)
        API->>Worker: Enqueue Job on Redis
        Worker->>Store: Download & Extract Source ZIP
        Worker->>Worker: Decrypt Env Vars + Install & Build
        Worker->>Store: Upload Built Artifacts
        Worker->>DB: Stream Logs, Verify & Promote ready
    end
    User->>UI: Visit /sites/[slug] or Custom Domain
```

### Key Pipeline Steps

1. **Session & Tenant Routing:** `src/proxy.ts` enforces Supabase session validation on protected pages and routes multi-tenant hostnames (`<slug>.<platformDomain>`, preview hosts, and verified custom domains).
2. **Client Packaging & Signed Upload:** Folders dropped onto `DragDropDeployZone` are scanned client-side (excluding `node_modules`, `.git`, `.next`, `.turbo`, `.cache`) and compressed with `fflate`. Archives upload directly to Supabase Storage via `/api/uploads/presign`, bypassing Vercel's 4.5 MB request-body ceiling.
3. **Archive & Framework Validation:** `extractZipBufferToMap` verifies ZIP magic headers, blocks path traversal (`..` / absolute paths), and enforces 50 MiB archive / 100 MiB extracted / 5,000-file limits. `validateUploadedProjectFiles` classifies static sites vs. source builds.
4. **Build & Publish Execution:** Pure static bundles (and uploads already containing `dist/index.html`, `build/index.html`, or `out/index.html`) publish concurrently to storage and verify via HMAC-guarded `/d/[deploymentId]`. Source builds run inside `worker/index.ts` via Redis + BullMQ with redacted logs.
5. **Atomic Promotion:** Verified production deployments update `projects.active_deployment_id`, triggering PostgreSQL to sync `published_routes` so `/sites/<slug>` serves immediately with instant rollback support.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Framer Motion, Radix UI, Lucide React |
| **Backend & Security** | Next.js Route Handlers, `src/proxy.ts`, Zod v4, `node:dns/promises`, `node:crypto` (AES-256-GCM & HMAC) |
| **Auth & Database** | Supabase Auth (`@supabase/ssr`), Supabase PostgreSQL 17 with RLS, DB triggers & Realtime |
| **Object Storage** | Supabase Storage (`uploads` & `deployments` buckets), AWS S3 / Cloudflare R2 (`@aws-sdk/client-s3`), local disk fallback |
| **Hosting Adapters** | `quantumhost-edge`, `cloudflare-saas`, `cloudflare-pages` Direct Upload API |
| **Build Queue** | Redis + BullMQ (`ioredis`, `bullmq`), `tsx` worker (`worker/index.ts`), `fflate`, optional Docker (`worker/Dockerfile`) |
| **AI Layer** | Provider-independent REST client (`gemini`, `openai`, `anthropic`, `openai_compatible`) |
| **Testing & Tooling** | Vitest 4, ESLint 9, TypeScript (`tsc --noEmit`), Vercel (`vercel.json`) |

---

## 📁 Project Architecture

```text
QuantumHost/
├── docs/                  # Architecture, DB schema, security & API docs
├── public/images/         # Landing page visual assets
├── screenshots/           # Application screenshots & capture guide
├── supabase/migrations/   # Postgres schema, RLS, triggers & buckets
├── worker/
│   ├── Dockerfile         # Container image for isolated build workers
│   └── index.ts           # BullMQ worker ("quantumhost-builds")
├── tests/                 # Vitest security, upload, engine & host tests
├── src/
│   ├── proxy.ts           # Tenant host rewriting & auth boundary
│   ├── types/database.ts  # Generated Supabase database types
│   ├── app/
│   │   ├── (app)/         # Protected dashboard, projects, deploys, monitor, usage, copilot
│   │   ├── api/           # REST endpoints (uploads, presign, complete, deployments, domains, ai, health)
│   │   ├── auth/          # /auth/callback & /auth/signout
│   │   ├── d/[deploymentId]/   # Immutable deployment preview route
│   │   ├── sites/[slug]/       # Live production site + bandwidth metering
│   │   ├── login/ register/    # Email/password auth screens
│   │   └── forgot-password/ reset-password/
│   ├── components/        # UI primitives, DragDropDeployZone, timeline, copilot, monitoring
│   └── lib/               # Validation, storage, lifecycle, hosting adapters, security & AI
├── .env.example           # Environment template
├── next.config.ts         # Next.js settings & HTTP security headers
├── vercel.json            # Vercel build & cron config
└── package.json           # Scripts & dependencies
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js `20+`** and **npm** (`package-lock.json` is tracked)
- A **Supabase** project
- **Optional for source builds (`Vite` / `React` / `Astro`):** Redis (local or Docker) for `worker/index.ts` *(static HTML/CSS/JS/ZIP sites deploy without Redis)*

### 1. Clone & Install

```bash
git clone https://github.com/Pratik-dotcom-11/QuantumHost.git
cd QuantumHost
npm install
```

### 2. Configure Supabase

1. Apply all SQL migrations in [`supabase/migrations/`](supabase/migrations) in order (`202611260001` → `202611280007`) via the Supabase SQL Editor or CLI.
2. Under **Authentication → Providers → Email**, ensure Email authentication is enabled.
3. Under **Authentication → URL Configuration**, add your redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://your-domain.com/auth/callback` *(for remote deployments)*

### 3. Set Up Environment Variables

```bash
cp .env.example .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Populate `.env.local` *(never commit secrets or service keys)*:

| Variable | Required | Purpose |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL (`http://localhost:3000`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only service role key (storage, worker, HMAC) |
| `ENCRYPTION_MASTER_KEY` | Yes | 64-char hex key for AES-256-GCM secret encryption |
| `ARTIFACT_STORAGE_PROVIDER` | Optional | `local`, `supabase`, or `s3` |
| `LOCAL_STORAGE_DIR` | Optional | Local artifact folder (`.quantumhost-storage`) |
| `S3_ENDPOINT`, `S3_REGION` | If `s3` | S3 / Cloudflare R2 endpoint & region |
| `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | If `s3` | S3 / R2 bucket & access credentials |
| `REDIS_URL` | Source builds | Redis URL (default `redis://127.0.0.1:6379`) |
| `WORKER_CONCURRENCY`, `BUILD_TIMEOUT_MS`, `BUILD_MAX_OUTPUT_BYTES` | Optional | Worker concurrency, timeout & output caps |
| `DOCKER_ISOLATION` | Optional | `true` to isolate build scripts in Docker containers |
| `HOSTING_PROVIDER` | Optional | `quantumhost-edge` (default), `cloudflare-saas`, `cloudflare-pages` |
| `NEXT_PUBLIC_PLATFORM_DOMAIN` | Optional | Wildcard domain for `<slug>.<domain>` routing |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_ACCOUNT_ID` | If CF | Cloudflare Custom Hostnames / Pages credentials |
| `CLOUDFLARE_CUSTOM_ORIGIN_DOMAIN`, `CLOUDFLARE_PAGES_PROJECT_PREFIX` | If CF | Custom origin host & Pages project prefix |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL` | Optional | Default LLM fallback (`gemini`, `openai`, `anthropic`, `openai_compatible`) |
| `CRON_SECRET` | Optional | Bearer secret protecting `/api/monitoring/cron` |

### 4. Run Locally

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000).

**Optional — Start Redis & Isolated Build Worker (for source-code frameworks):**

```bash
docker run -d --name quantumhost-redis -p 6379:6379 redis:7-alpine
npm run worker:dev
```

### 5. Run Checks & Build

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 🔒 Security and Privacy

Key protections verified in the repository (see [`docs/SECURITY.md`](docs/SECURITY.md)):

- **Authentication & Sessions:** Passwords are handled exclusively by Supabase Auth (never stored in app tables). `src/proxy.ts`, `requirePageUser()`, and `requireApiUser()` enforce JWT and session validation.
- **Row Level Security (RLS):** Enabled across all 12 PostgreSQL tables so users can only access rows matching `auth.uid() = user_id` (or `auth.uid() = id` on `profiles`).
- **Private Storage & Verification:** `uploads` and `deployments` buckets are private (`public: false`). Upload completion verifies `${userId}/${uploadId}/source.zip` ownership, and pre-ready preview checks use timing-safe HMAC signatures (`x-quantumhost-verify`).
- **Archive Hardening:** `src/lib/uploads/archive.ts` checks ZIP magic bytes, rejects `..` / null bytes / absolute paths (Zip-Slip protection), skips `.git` and `node_modules`, and caps uploads at 50 MiB (100 MiB extracted / 5,000 files).
- **Encryption at Rest:** Environment variables and user AI keys use `AES-256-GCM` encryption and are redacted from build logs.
- **SSRF & API Validation:** `src/lib/security/url-safety.ts` blocks private, loopback, link-local, and cloud-metadata IP ranges before health probes or custom AI requests. Endpoints also enforce Zod validation, UUID checks, redirect sanitization, and sliding-window rate limits.

**Known Security Boundaries:**
- Build commands execute in isolated temp directories with platform secrets stripped unless `DOCKER_ISOLATION=true` is enabled on a Docker host.
- API rate limiting defaults to an in-memory per-instance sliding window.

---

## 🗺️ Project Status and Roadmap

| Status | Milestone |
| :---: | :--- |
| ✅ **Completed** | Email & password auth (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`) + `profiles` RLS sync |
| ✅ **Completed** | Drag-and-drop folder, ZIP & HTML upload UI with signed Supabase uploads (up to 50 MiB), Zip-Slip checks & live progress |
| ✅ **Completed** | Framework detection (`Static HTML`, `Vite`, `React`, `Astro`, exported `Next.js`) + **Deploy Intelligence** pre-flight analyzer |
| ✅ **Completed** | 10-state deployment engine, concurrent artifact uploads, BullMQ worker, streaming logs & verified atomic rollbacks |
| ✅ **Completed** | Multi-adapter hosting (`quantumhost-edge`, `cloudflare-saas`, `cloudflare-pages`), custom domain DNS checks, **Live Health Monitor**, **Resource Transparency** & BYOK **Deployment Copilot** |
| ✅ **Completed** | Core Vitest suite (31 tests across crypto, archive checks, SSRF, rate limits, engine lifecycle, hosting/rollbacks & differentiators) |
| 🛠️ **In Development** | Removing minor leftover files from earlier auth exploration (e.g., `/api/auth/google/check`) and capturing remaining dashboard UI screenshots |
| 📋 **Planned** | Managed cloud worker deployment templates without local Redis, Playwright end-to-end UI tests, and additional static presets (e.g., SvelteKit static, Hugo/Eleventy) |

---

## ⚠️ Known Limitations

1. **Static & Client-Rendered Scope:** Supports static HTML/CSS/JS sites and static/SPA builds (`Vite`, `React`, `Astro`, `Next.js` with `output: 'export'`). Persistent server runtimes (SSR Next.js, Express, Fastify) are rejected during validation.
2. **Source Builds Require a Worker:** Pre-built HTML/CSS/JS and pre-built `dist/` bundles deploy directly in serverless environments. Source-code projects needing `npm ci` + `npm run build` require Redis (`REDIS_URL`) and `npm run worker:dev`.
3. **Upload & Size Limits:** Archives are limited to **50 MiB** (matching Supabase free-tier object caps), 100 MiB extracted, and 5,000 files. Cloudflare Pages adapter enforces a 25 MiB per-file cap.
4. **Supabase Built-in Email Rate Limits:** Free-tier built-in email delivery limits verification/recovery messages (~2/hour); configuring a custom SMTP provider in Supabase Auth is recommended for heavy testing.
5. **Custom Domain Prerequisites:** Domain verification requires DNS control (`TXT` + `CNAME`), and automated edge TLS issuance requires Cloudflare for SaaS (`CLOUDFLARE_ZONE_ID`).
6. **AI API Key Requirement:** Deployment Copilot features require either `AI_API_KEY` or a user-supplied key saved in **Settings**.

---

## 🏆 Why QuantumHost Deserves Attention

> *"What if deploying a frontend website could be as effortless as dropping a folder—while still giving developers the pre-flight intelligence, live pipeline telemetry, uptime probes, and AI error triage usually reserved for complex DevOps platforms?"*

- **Innovation:** Combines upload-first simplicity with five operational pillars (**Deploy Intelligence**, **Deployment Timeline**, **Live Health Monitor**, **Resource Transparency**, and **Deployment Copilot**) in one unified control plane.
- **Technical Depth:** Solves real cloud infrastructure challenges—direct signed storage uploads bypassing 4.5 MB serverless limits, Zip-Slip sanitization, a database-enforced state-machine trigger, HMAC-authenticated pre-ready verification, AES-256-GCM secret redaction, SSRF-hardened monitoring, and modular hosting adapters.
- **Real-World Impact:** Removes repository and DevOps setup barriers for students, first-time builders, freelancers, and rapid prototype teams.

---

## 🤝 Contributing

1. **Fork** the repository on GitHub.
2. **Create a feature branch:** `git checkout -b feat/your-improvement`
3. **Make your changes** and confirm `npm run typecheck`, `npm run lint`, and `npm test` pass.
4. **Open a Pull Request** describing your changes and verification steps, or open an issue to report bugs.

---

## 📜 License and Acknowledgments

- **License:** No `LICENSE` file is currently present in this repository. All rights remain reserved by the author until an explicit license is added.
- **Built With:** [Next.js](https://nextjs.org/), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS](https://tailwindcss.com/), [Supabase](https://supabase.com/), [BullMQ](https://docs.bullmq.io/), [fflate](https://github.com/101arrowz/fflate), [Framer Motion](https://www.framer.com/motion/), [Radix UI](https://www.radix-ui.com/), [Lucide Icons](https://lucide.dev/), [Vitest](https://vitest.dev/), and [Cloudflare](https://www.cloudflare.com/) APIs.

---

## 📬 Contact and Project Information

- **Repository:** [github.com/Pratik-dotcom-11/QuantumHost](https://github.com/Pratik-dotcom-11/QuantumHost)
- **Maintainer:** [@Pratik-dotcom-11](https://github.com/Pratik-dotcom-11)
- **Live Public Demo:** Not currently published as an open unauthenticated demo; follow [Getting Started](#-getting-started) to run and evaluate the platform locally against Supabase.

---

<div align="center">
  <strong>QuantumHost — Deploy Beyond Limits.</strong>
</div>
