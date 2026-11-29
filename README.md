<div align="center">

<img src="public/images/hero-eclipse-horizon.jpg" alt="QuantumHost — Deploy Beyond Limits Banner" width="100%" />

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
  <a href="https://github.com/Pratik-dotcom-11/QuantumHost"><img src="https://img.shields.io/badge/GitHub-Pratik--dotcom--11%2FQuantumHost-181717?style=flat-square&logo=github" alt="GitHub Repository" /></a>
  <img src="https://img.shields.io/badge/Auth-Email%20%26%20Password%20Only-f4ba4a?style=flat-square" alt="Email & Password Auth" />
  <img src="https://img.shields.io/badge/Scope-Frontend%20%26%20Static%20Hosting-2a231b?style=flat-square" alt="Frontend & Static Hosting" />
</p>

[The Problem](#-the-problem) •
[The Solution](#-the-solution) •
[Key Features](#-key-features) •
[Architecture](#-how-it-works) •
[Getting Started](#-getting-started) •
[Hackathon Pitch](#-why-quantumhost-deserves-attention)

</div>

---

## 📑 Table of Contents

1. [The Problem](#-the-problem)
2. [The Solution](#-the-solution)
3. [Key Features](#-key-features)
4. [Why Choose QuantumHost?](#-why-choose-quantumhost)
5. [QuantumHost vs. Traditional Deployment Workflows](#-quantumhost-vs-traditional-deployment-workflows)
6. [Application Preview](#-application-preview)
7. [How It Works](#-how-it-works)
8. [Technology Stack](#-technology-stack)
9. [Project Architecture](#-project-architecture)
10. [Getting Started](#-getting-started)
11. [Security and Privacy](#-security-and-privacy)
12. [Project Status and Roadmap](#-project-status-and-roadmap)
13. [Known Limitations](#-known-limitations)
14. [Why QuantumHost Deserves Attention (Hackathon Presentation)](#-why-quantumhost-deserves-attention)
15. [Contributing](#-contributing)
16. [License and Acknowledgments](#-license-and-acknowledgments)
17. [Contact and Project Information](#-contact-and-project-information)

---

## 🔍 The Problem

Deploying a modern frontend website still introduces unnecessary friction—especially for students, beginner developers, freelancers, and builders shipping quick client prototypes:

1. **Deployment feels intimidating for newcomers:** Moving from `index.html` or `npm run build` on a laptop to a live URL often requires navigating unfamiliar DevOps terminology and fragmented cloud consoles.
2. **Hosting setup requires infrastructure knowledge:** Configuring build commands, output directories, environment secrets, DNS records, and TLS status across separate dashboards creates avoidable mistakes.
3. **Mandatory Git workflows slow down quick launches:** Connecting repositories, authorizing OAuth apps, selecting branches, and debugging webhook permissions add steps when a developer simply wants to publish a folder or ZIP bundle.
4. **Build, hosting, and monitoring live in silos:** After shipping a site, developers often need separate tools to inspect deployment logs, monitor live uptime latency, or track bandwidth and storage usage.
5. **Cryptic deployment failures leave developers stuck:** Generic exit codes (`Command exited with code 1`) offer little clarity to inexperienced developers on *why* a build or configuration failed.
6. **Limited post-deploy visibility:** Many lightweight upload tools show a "deployed" badge without exposing lifecycle stages, verification checks, rollback history, or ongoing endpoint health.

Existing developer platforms solve CI/CD-driven production workflows very well. **QuantumHost** explores a complementary path: an **upload-first frontend deployment control plane** that prioritizes simplicity, transparency, and built-in operational visibility from the first drag-and-drop.

---

## 💡 The Solution

QuantumHost brings Netlify-style drag-and-drop simplicity together with transparent pipeline telemetry and pre-deployment diagnostics—without requiring GitHub OAuth or repository webhooks.

```mermaid
flowchart LR
    A["1. Sign Up / Log In<br/>(Email & Password)"] --> B["2. Drop Folder, ZIP, or HTML<br/>(Direct Signed Upload up to 50 MiB)"]
    B --> C["3. Validate & Inspect<br/>(Zip-Slip Guard + Framework Detection)"]
    C --> D["4. Configure Build<br/>(Commands, Output Dir, Encrypted Env)"]
    D --> E{"Pre-built Static<br/>or Source Build?"}
    E -- "Pre-built HTML / dist" --> F["Direct Object Storage Publish<br/>(No Worker Needed)"]
    E -- "Vite / React / Astro Source" --> G["Redis + BullMQ Isolated Worker<br/>(Install & Build Sandbox)"]
    F --> H["5. Verify Entry & Serve Live<br/>(/sites/slug & /d/deploymentId)"]
    G --> H
    H --> I["6. Monitor, Meter & Troubleshoot<br/>(Timeline, Uptime, Usage, AI Copilot)"]
```

### The QuantumHost User Journey

1. **Create an account:** Register and verify via standard email and password (no social login required; supports Gmail, Outlook, Yahoo, university, and business email addresses).
2. **Upload your frontend project:** Drag and drop a project folder, select multiple HTML/CSS/JS files, or browse a `.zip` archive (up to 50 MiB, automatically excluding `node_modules` and `.git`).
3. **Inspect readiness automatically:** QuantumHost unwraps archives safely, classifies pre-built static sites vs. framework source builds, and runs **Deploy Intelligence** checks.
4. **Configure and deploy:** Review auto-populated install/build commands, output directory, Node.js runtime (`18` / `20` / `22` / `24`), and encrypted environment variables.
5. **Track real progress:** Watch live pipeline stages (`queued → validating → initializing → building → uploading → deploying → verifying → ready`) and streaming logs.
6. **Go live and operate:** Access immutable preview URLs (`/d/<deploymentId>`), live production routes (`/sites/<slug>` or custom domain), atomic rollbacks, uptime monitoring, resource usage telemetry, and AI failure diagnosis.

---

## ✨ Key Features

### Core Platform Features

| Capability | Implementation Details |
| :--- | :--- |
| **Email & Password Authentication** | Full registration, real email verification, login, forgot/reset password recovery, and session persistence powered by **Supabase Auth** (`@supabase/ssr`) + per-user `profiles` synced via database triggers and protected by RLS. |
| **Drag-and-Drop Folder, ZIP & HTML Uploads** | Client-side folder scanning and `fflate` ZIP packaging (`node_modules` / `.git` excluded automatically), single/custom `.html` entry aliasing to `index.html`, and direct-to-Supabase Storage signed uploads (`/api/uploads/presign` → `/api/uploads/complete`) bypassing serverless 4.5 MB limits up to **50 MiB**. |
| **Project Validation & Framework Detection** | Parses `package.json`, lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`), `vite.config.*`, and `next.config.*` to auto-configure **Static HTML/CSS/JS**, **Vite**, **React**, **Astro**, and **Next.js (`output: 'export'`)**, while rejecting out-of-scope Node SSR servers cleanly. |
| **Pre-built Static & Isolated Worker Builds** | Pure static bundles publish straight to object storage even without Redis; source builds execute in isolated **BullMQ** worker processes (`worker/index.ts`) with optional Docker container isolation (`DOCKER_ISOLATION=true`). |
| **Encrypted Environment Variables** | Per-project secrets (`production`, `preview`, `all`) encrypted at rest with **AES-256-GCM** (`src/lib/crypto.ts`) and decrypted only inside the build sandbox with automatic log redaction. |
| **Immutable Preview & Production Routing** | Unique preview routes (`/d/<deploymentId>`), active production routes (`/sites/<slug>`), wildcard subdomain routing (`src/proxy.ts`), and modular adapters for `quantumhost-edge`, `cloudflare-saas`, and `cloudflare-pages` Direct Upload. |
| **Custom Domain Management** | Live DNS `TXT` ownership + `CNAME` routing checks via `node:dns/promises`, TLS status tracking, and optional Cloudflare for SaaS custom hostname provisioning. |

---

### 🌟 QuantumHost Differentiators

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>1. 🧠 Deploy Intelligence</h3>
      <p><strong>What it does:</strong> Statically analyzes uploaded project files and project settings (<code>src/lib/intelligence/deploy-analyzer.ts</code>) before and after upload.</p>
      <p><strong>Problem it solves:</strong> Catches missing <code>index.html</code>, framework mismatches, missing <code>scripts.build</code>, invalid output directories, missing lockfiles, Next.js non-exported SSR configs, native C/C++ addons, and unconfigured <code>.env.example</code> keys early.</p>
      <p><strong>Why it matters:</strong> Developers see actionable readiness blockers and warnings—with one-click recommended config fixes—before wasting a build cycle.</p>
    </td>
    <td width="50%" valign="top">
      <h3>2. ⏱️ Deployment Timeline</h3>
      <p><strong>What it does:</strong> Tracks every release across an enforced 10-state lifecycle (<code>queued</code> through <code>ready</code>/<code>failed</code>/<code>cancelled</code>) with a live visual stage pipeline, progress bar, streaming logs, and one-click verified rollbacks.</p>
      <p><strong>Problem it solves:</strong> Replaces opaque spinners with exact visibility into validation, build, upload, and verification stages—and prevents broken updates via atomic rollbacks to prior immutable artifacts.</p>
      <p><strong>Why it matters:</strong> Teams always know what stage is running and can revert production traffic in seconds without rebuilding.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>3. 💓 Live Health Monitor</h3>
      <p><strong>What it does:</strong> Automatically creates monitors for deployed projects and runs live SSRF-safe HTTP/HTTPS availability probes (<code>src/lib/monitoring/prober.ts</code>), logging status codes, response latency, and uptime check history.</p>
      <p><strong>Problem it solves:</strong> Ensures developers know immediately if a live site returns non-2xx errors or latency spikes, with scheduled check support via Vercel Cron (<code>/api/monitoring/cron</code>).</p>
      <p><strong>Why it matters:</strong> Post-deploy confidence doesn't end when a build passes—availability stays visible in the same dashboard.</p>
    </td>
    <td width="50%" valign="top">
      <h3>4. 📊 Resource Transparency</h3>
      <p><strong>What it does:</strong> Aggregates metered platform consumption from <code>resource_usage_events</code> across artifact storage bytes, build duration seconds, origin HTTP requests, and served origin bandwidth.</p>
      <p><strong>Problem it solves:</strong> Eliminates guesswork about hosting footprint by recording real per-project and per-deployment resource events rather than displaying placeholder charts.</p>
      <p><strong>Why it matters:</strong> Gives developers and reviewers clear operational accountability for storage and traffic usage.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <h3>5. 🤖 Deployment Copilot</h3>
      <p><strong>What it does:</strong> A provider-independent AI assistant (<code>src/lib/ai/provider.ts</code>, <code>/copilot</code>, <code>/api/ai/diagnose</code>) supporting <strong>Google Gemini</strong>, <strong>OpenAI</strong>, <strong>Anthropic Claude</strong>, and custom OpenAI-compatible endpoints (BYOK encrypted with AES-256-GCM or server fallback key).</p>
      <p><strong>Problem it solves:</strong> Reads actual failed deployment logs, project settings, and deploy intelligence findings to summarize root causes and suggest concrete fixes in plain English.</p>
      <p><strong>Why it matters:</strong> Helps beginner and experienced developers alike resolve build and configuration issues without digging blindly through raw terminal output.</p>
    </td>
  </tr>
</table>

---

## 🎯 Why Choose QuantumHost?

- **Zero GitHub dependency:** Deploy directly from any local folder, static `.html` file, or `.zip` bundle—no repository setup, OAuth app permissions, or webhook maintenance needed.
- **Beginner-friendly yet technically grounded:** Visual upload progress and plain-English diagnostics wrap a real PostgreSQL + RLS + object-storage + BullMQ pipeline.
- **Unified operational dashboard:** Manage projects, deployments, encrypted env vars, custom domains, health checks, metered usage, and AI failure analysis from one workspace.
- **Built for real users:**
  - **Students & beginner frontend developers** publishing class projects, portfolios, and static assignments.
  - **Hackathon builders & indie makers** shipping landing pages and Vite/React SPAs fast.
  - **Freelancers & small teams** handing off static sites with preview URLs, rollback history, and uptime checks.

---

## ⚖️ QuantumHost vs. Traditional Deployment Workflows

> **QuantumHost focuses on combining an accessible upload-first workflow with deployment intelligence and operational visibility.**

| Workflow Dimension | QuantumHost | Traditional Git-Centric CI/CD Platforms (e.g., Vercel, Netlify, Cloudflare Pages) | Manual Object Storage / VPS Setup |
| :--- | :--- | :--- | :--- |
| **Project Upload** | Drag-and-drop folders, `.zip` archives, or `.html` files as the primary workflow (Netlify also supports manual drop alongside Git). | Primarily repository-driven (`git push` previews/builds), with CLI or secondary manual upload options. | Manual CLI sync (`scp`, `rclone`, S3 CLI) and web server setup. |
| **GitHub Dependency** | **None.** Email/password auth and upload-only workflow by design. | Optimized around Git provider OAuth, webhooks, and branch previews. | Optional, depending on custom scripts. |
| **Deployment Visibility** | Real-time 10-state pipeline UI, percentage progress, streaming logs, and pre-deploy readiness checks built in. | Mature build logs and commit-linked previews; external monitoring often configured separately. | Raw terminal logs; no unified timeline UI out of the box. |
| **Error Assistance** | **Deploy Intelligence** pre-flight checks + BYOK **Deployment Copilot** log triage. | Platform-specific build diagnostics and documentation links. | Manual debugging. |
| **Deployment Timeline & Rollback** | Chronological history with verified atomic rollbacks between stored artifacts. | Instant rollbacks and deployment history on supported static/edge platforms. | Custom symlinks or manual re-upload. |
| **Website Health Monitoring** | Built-in SSRF-safe HTTP/HTTPS uptime probes and latency history per project. | Typically relies on external uptime services or add-on observability integrations. | Requires external monitoring tools. |
| **Resource Transparency** | Real event-metered storage, build seconds, HTTP requests, and origin bandwidth view. | Billing & analytics dashboards tuned to platform quotas. | Cloud provider billing dashboards. |

---

## 🖼️ Application Preview

> Screenshots of the live UI are not yet committed to [`screenshots/`](screenshots/README.md). Below are the dedicated preview slots for judges and reviewers; capture instructions are documented in [`screenshots/README.md`](screenshots/README.md). Meanwhile, the platform landing artwork used inside the live application hero is stored at [`public/images/hero-eclipse-horizon.jpg`](public/images/hero-eclipse-horizon.jpg).

| View | Preview Slot | Description |
| :--- | :--- | :--- |
| **Landing Page** (`/`) | `screenshots/landing.png` *(Pending capture)* | Golden-eclipse hero, interactive workbench showcase, and capability tabs. |
| **Authentication** (`/login`, `/register`) | `screenshots/auth.png` *(Pending capture)* | Email/password sign-in, verification workflow, and password recovery. |
| **Dashboard** (`/dashboard`) | `screenshots/dashboard.png` *(Pending capture)* | Workspace overview of projects, active deployments, domains, and health status. |
| **Upload & Validation** (`/projects/new`) | `screenshots/upload-zone.png` *(Pending capture)* | Folder/ZIP/HTML dropzone with live progress, framework detection, and Deploy Intelligence. |
| **Deployment Timeline** (`/deployments/[id]`) | `screenshots/deployment-timeline.png` *(Pending capture)* | 10-state pipeline progress bar, streaming logs, preview/live URLs, and rollback controls. |
| **Health Monitor** (`/monitoring`) | `screenshots/monitoring.png` *(Pending capture)* | Live endpoint HTTP probes, latency history, and uptime checks. |
| **Deployment Copilot & Usage** (`/copilot`, `/usage`) | `screenshots/copilot.png` *(Pending capture)* | AI root-cause diagnosis and metered storage/bandwidth/build telemetry. |

---

## ⚙️ How It Works

```mermaid
sequenceDiagram
    actor User
    participant UI as Next.js Control Plane UI
    participant Auth as Supabase Auth & Proxy
    participant API as Next.js API Routes
    participant Store as Object Storage (Supabase / S3 / Local)
    participant DB as Supabase PostgreSQL (RLS)
    participant Worker as BullMQ Worker (Source Builds Only)

    User->>Auth: Register / Login (Email + Password)
    Auth-->>User: Verified HTTP-only Cookie Session
    User->>UI: Drop Folder, ZIP, or HTML File
    UI->>API: POST /api/uploads/presign
    API-->>UI: Signed Storage Upload URL (or multipart fallback)
    UI->>Store: Direct XHR Upload (up to 50 MiB, live byte progress)
    UI->>API: POST /api/uploads/complete
    API->>Store: Download & Extract (fflate + Zip-Slip Guard)
    API->>DB: Save project_uploads + Deploy Intelligence Report
    User->>API: POST /api/deployments
    alt Pre-built Static HTML / dist
        API->>Store: Concurrent Upload of Static Artifact Files
        API->>Store: Verify index.html & Live Preview (/d/[id])
        API->>DB: Transition ready & Update published_routes
    else Source-Code Build (Vite / React / Astro / Next Export)
        API->>Worker: Enqueue Job on Redis Queue
        Worker->>Store: Download Source ZIP & Extract to Sandbox
        Worker->>Worker: Decrypt Env Vars + Run Install & Build
        Worker->>Store: Upload Built Output Directory
        Worker->>DB: Stream Logs, Verify & Promote ready
    end
    User->>UI: Open /sites/[slug] or Custom Domain
```

### End-to-End Lifecycle Stages

1. **Authentication & Route Protection:** `src/proxy.ts` enforces Supabase session verification on protected workspace routes (`/dashboard`, `/projects`, `/deployments`, `/domains`, `/monitoring`, `/usage`, `/settings`) and rewrites multi-tenant hostnames (`<slug>.<platformDomain>`, preview prefixes, and verified custom domains).
2. **Upload & Packaging:** Folders dropped onto `DragDropDeployZone` are scanned recursively client-side (ignoring `node_modules`, `.git`, `.next`, `.turbo`, `.cache`) and compressed with `fflate`. Large uploads go straight to Supabase Storage via signed URLs (`/api/uploads/presign`), eliminating Vercel's 4.5 MB request-body ceiling.
3. **Validation & Classification:** `extractZipBufferToMap` blocks Zip-Slip (`..`), null bytes, oversized archives (`> 50 MiB`), and file bombs (`> 5,000` files / `> 100 MiB` extracted). `validateUploadedProjectFiles` detects whether the bundle is ready for instant static publishing (`pre_built_static`) or requires a build (`source_code`).
4. **Execution & Hosting:**
   - **Pre-built static sites** (or uploads already containing `dist/index.html`, `build/index.html`, or `out/index.html`) deploy concurrently to object storage (`Supabase Storage`, `S3 / Cloudflare R2`, or local storage) and verify entry readability + internal HMAC-authorized HTTP serving on `/d/[deploymentId]`.
   - **Source-code frameworks** run inside `worker/index.ts` via BullMQ + Redis, with sanitized environment variables (control-plane secrets stripped) and automatic secret redaction in `deployment_logs`.
5. **Verification & Promotion:** Once verified, production deployments update `projects.active_deployment_id`, triggering PostgreSQL to sync `published_routes` so `/sites/<slug>` (and verified custom domains) immediately serve the new artifact with zero-rebuild rollback support.

---

## 🛠️ Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Framer Motion, Radix UI (`dialog`, `select`, `switch`, `tabs`, `slot`), Lucide React |
| **Backend & Routing** | Next.js Route Handlers (`src/app/api/**`), Request Proxy (`src/proxy.ts`), Zod v4 validation, `node:dns/promises`, `node:crypto` (AES-256-GCM & HMAC) |
| **Authentication** | Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) — Email/Password, email confirmation, password recovery, and PKCE callback verification |
| **Database** | Supabase PostgreSQL 17 with Row Level Security (RLS), triggers (`sync_published_route`, `validate_deployment_status_transition`, `handle_new_user`), and Realtime subscriptions |
| **Object Storage** | Supabase Storage (`uploads` and `deployments` private buckets), AWS S3 / Cloudflare R2 (`@aws-sdk/client-s3`), and local filesystem fallback |
| **Hosting Adapters** | `quantumhost-edge` (`/sites/[slug]`, `/d/[deploymentId]`, subdomain/custom-domain routing), `cloudflare-saas` (Custom Hostnames), `cloudflare-pages` (Direct Upload API) |
| **Build Queue & Worker** | Redis + BullMQ (`ioredis`, `bullmq`), `tsx` worker entrypoint (`worker/index.ts`), `fflate` ZIP archiving/extraction, optional Docker CLI sandbox (`worker/Dockerfile`) |
| **AI Integration** | Provider-independent REST layer (`src/lib/ai/provider.ts`) supporting Google Gemini, OpenAI, Anthropic Claude, and OpenAI-compatible endpoints |
| **Tooling & Testing** | Vitest 4 (`tests/*.test.ts`), ESLint 9 (`eslint-config-next`), TypeScript (`tsc --noEmit`), Vercel deployment config (`vercel.json`) |

---

## 📁 Project Architecture

```text
QuantumHost/
├── docs/                          # Technical specs (Architecture, DB Schema, Security, APIs, Limitations)
├── public/images/                 # Landing page visual assets
├── screenshots/                   # Dedicated directory for UI screenshots + capture checklist
├── supabase/migrations/           # PostgreSQL schema, RLS policies, triggers, and storage buckets
├── worker/
│   ├── Dockerfile                 # Container definition for running isolated build workers
│   └── index.ts                   # BullMQ worker listening on "quantumhost-builds"
├── tests/                         # Vitest unit & integration suites (crypto, security, engine, hosting, uploads)
├── src/
│   ├── proxy.ts                   # Edge multi-tenant host rewriting & Supabase JWT session boundary
│   ├── types/database.ts          # Typed Supabase schema definitions
│   ├── app/
│   │   ├── (app)/                 # Authenticated dashboard routes (dashboard, projects, deployments, domains, monitoring, usage, settings, copilot)
│   │   ├── api/                   # REST API handlers (uploads, presign, complete, projects, deployments, domains, monitoring, usage, profile, ai, health)
│   │   ├── auth/                  # /auth/callback & /auth/signout
│   │   ├── d/[deploymentId]/      # Immutable artifact preview server
│   │   ├── sites/[slug]/          # Active production site server + origin bandwidth metering
│   │   ├── login/ register/       # Email/password authentication pages
│   │   └── forgot-password/ reset-password/
│   ├── components/
│   │   ├── ai/                    # Deployment Copilot chat & analysis UI
│   │   ├── deployments/           # Live log terminal, timeline, rollback & pipeline controls
│   │   ├── intelligence/          # Deploy Intelligence readiness panel
│   │   ├── monitoring/            # Uptime probe UI & latency visualizations
│   │   ├── projects/              # DragDropDeployZone, project wizard & build configuration
│   │   └── ui/                    # Reusable dark-mode design primitives
│   └── lib/
│       ├── ai/                    # Multi-provider AI client
│       ├── deployments/           # 10-state lifecycle machine & hosting provider adapters
│       ├── hosting/               # Host parsing, Cloudflare SaaS & Cloudflare Pages Direct Upload
│       ├── intelligence/          # Static pre-deployment analyzer
│       ├── monitoring/            # HTTP health prober
│       ├── queue/                 # BullMQ queue producer
│       ├── security/              # SSRF URL guard, rate limiter, redirect sanitizer, UUID checks
│       ├── storage/               # Concurrent Supabase / S3 / local artifact & source storage
│       ├── supabase/              # Browser, server, and admin Supabase clients
│       ├── uploads/               # fflate archive validator & shared server upload finalizer
│       ├── validation/            # Project type & framework classifier
│       └── worker/                # Static & isolated sandbox build execution
├── .env.example                   # Documented environment variable template
├── next.config.ts                 # Next.js configuration & security headers
├── vercel.json                    # Vercel framework & cron probe configuration
└── package.json                   # Scripts & dependencies
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `20+` (LTS recommended) and **npm** (`package-lock.json` is tracked)
- A **Supabase** project (free tier works cleanly)
- **Optional for source-code builds** (`Vite` / `React` / `Astro` / exported `Next.js` needing `npm ci && npm run build`): **Redis** (local or Docker) to run the isolated BullMQ worker. *(Pre-built HTML/CSS/JS/ZIP sites deploy directly without Redis.)*

### 1. Clone the Repository

```bash
git clone https://github.com/Pratik-dotcom-11/QuantumHost.git
cd QuantumHost
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Supabase Database, Auth & Storage

1. Create a project in [Supabase](https://supabase.com/).
2. Apply all SQL migrations located in [`supabase/migrations/`](supabase/migrations) in chronological order (`202611260001` through `202611280007`) via the Supabase SQL Editor or Supabase CLI. These create all 12 tables, RLS policies, triggers, and private `uploads` / `deployments` storage buckets.
3. In **Supabase Dashboard → Authentication → Providers → Email**, confirm **Email** sign-in is enabled.
4. In **Supabase Dashboard → Authentication → URL Configuration**, add your redirect URLs:
   - `http://localhost:3000/auth/callback`
   - `https://your-production-domain.com/auth/callback` *(if deploying remotely)*

### 4. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Generate a 32-byte hex `ENCRYPTION_MASTER_KEY`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Fill in the required variables in `.env.local` *(never commit secrets or service-role keys)*:

| Variable | Required? | Purpose |
| :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical app URL (e.g., `http://localhost:3000`). |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Supabase anon/publishable client key (`NEXT_PUBLIC_SUPABASE_ANON_KEY` also accepted). |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (Server) | Server-only Supabase service key for storage, signed upload URLs, workers, and preview verification HMACs. |
| `ENCRYPTION_MASTER_KEY` | Yes | 64-char hex key (AES-256-GCM) for encrypting project env vars & user AI keys. |
| `ARTIFACT_STORAGE_PROVIDER` | Optional | `local`, `supabase`, or `s3` (Cloudflare R2 / AWS S3). Defaults to `supabase` on Vercel when service key is set, else `local`. |
| `LOCAL_STORAGE_DIR` | Optional | Local artifact directory when using `local` storage (default: `.quantumhost-storage`). |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | If `s3` | S3-compatible / Cloudflare R2 credentials. |
| `REDIS_URL` | For source builds | Redis connection URL (default: `redis://127.0.0.1:6379`). |
| `WORKER_CONCURRENCY`, `BUILD_TIMEOUT_MS`, `BUILD_MAX_OUTPUT_BYTES`, `DOCKER_ISOLATION` | Optional | BullMQ worker tuning, build caps, and optional Docker container isolation. |
| `HOSTING_PROVIDER` | Optional | `quantumhost-edge` (default), `cloudflare-saas`, or `cloudflare-pages`. |
| `NEXT_PUBLIC_PLATFORM_DOMAIN` | Optional | Wildcard domain for `<slug>.<domain>` subdomain routing. |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_CUSTOM_ORIGIN_DOMAIN`, `CLOUDFLARE_PAGES_PROJECT_PREFIX` | If Cloudflare | Credentials for Cloudflare Custom Hostnames or Pages Direct Upload. |
| `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY`, `AI_BASE_URL` | Optional | Server fallback LLM config (`gemini`, `openai`, `anthropic`, `openai_compatible`); users can also bring their own keys in **Settings**. |
| `CRON_SECRET` | Optional | Bearer secret protecting `/api/monitoring/cron`. |

### 5. Run Locally

Start the Next.js control plane:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

**Optional — Run Redis + Isolated Build Worker (for Vite / React / Astro source builds):**

```bash
docker run -d --name quantumhost-redis -p 6379:6379 redis:7-alpine
npm run worker:dev
```

### 6. Verify Checks & Production Build

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## 🔒 Security and Privacy

Every major security boundary in QuantumHost is enforced in code and database schema (see [`docs/SECURITY.md`](docs/SECURITY.md) for details):

- **Authentication & Sessions:** Passwords are managed exclusively by Supabase Auth (never stored in application tables). `src/proxy.ts` validates JWT claims on protected paths, and `requirePageUser()` / `requireApiUser()` enforce server-side session checks.
- **Database Row Level Security (RLS):** Enabled across all 12 application tables so authenticated users can only select, insert, update, or delete records matching `auth.uid() = user_id` (and `auth.uid() = id` on `profiles`).
- **Private Storage Buckets & Ownership Checks:** `uploads` and `deployments` buckets are private (`public: false`). Direct upload completion validates `${userId}/${uploadId}/source.zip` ownership before extraction, and pre-ready preview checks use timing-safe HMAC verification (`x-quantumhost-verify`).
- **Archive Hardening (`src/lib/uploads/archive.ts`):** Verifies ZIP magic bytes (`PK\x03\x04` / `PK\x05\x06`), rejects `..`, null bytes, and absolute paths (Zip-Slip prevention), ignores `.git` / `node_modules` / `__MACOSX`, and enforces 50 MiB upload, 100 MiB extracted, and 5,000-file caps.
- **Encryption at Rest:** Project environment variables and user AI provider API keys are encrypted using `AES-256-GCM` before database insertion and redacted if encountered in worker build output.
- **SSRF & Input Protections:** Uptime monitors and custom AI base URLs validate targets against private IPv4/IPv6, loopback, link-local, and cloud metadata CIDR ranges (`src/lib/security/url-safety.ts`). API endpoints apply Zod schema validation, UUID format guards, safe relative redirect sanitization, and sliding-window rate limiting.

**Security Caveats & Boundaries:**
- Build worker commands run as child processes inside temporary directories with platform secrets stripped unless `DOCKER_ISOLATION=true` is enabled on a Docker-capable worker host.
- API rate limiting currently uses an in-memory sliding window per server instance (`src/lib/security/rate-limit.ts`), which resets on cold starts.

---

## 🗺️ Project Status and Roadmap

| Status | Milestone |
| :---: | :--- |
| ✅ **Completed** | Email & password authentication (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`), email verification flow, and `profiles` RLS sync. |
| ✅ **Completed** | Drag-and-drop folder, ZIP, and HTML upload UI with signed Supabase Storage uploads (up to 50 MiB), Zip-Slip checks, and live byte progress. |
| ✅ **Completed** | Framework auto-detection (`Static HTML`, `Vite`, `React`, `Astro`, `Next.js` static export) and **Deploy Intelligence** pre-flight analyzer. |
| ✅ **Completed** | 10-state deployment lifecycle engine, concurrent artifact uploads, isolated BullMQ worker (`worker/index.ts`), live log streaming, and verified atomic rollbacks. |
| ✅ **Completed** | Multi-adapter hosting (`quantumhost-edge`, `cloudflare-saas`, `cloudflare-pages`), custom domain DNS/TLS verification, **Live Health Monitor**, **Resource Transparency**, and BYOK **Deployment Copilot**. |
| ✅ **Completed** | Core Vitest security & unit/integration test suite (31 tests across crypto, archive validation, SSRF, rate limits, engine lifecycle, hosting/rollbacks, and differentiators). |
| 🛠️ **In Development** | Removing minor legacy files left from earlier auth exploration (e.g., `/api/auth/google/check` and unused props) and capturing full UI screenshots for `screenshots/`. |
| 📋 **Planned** | Dedicated hosted worker deployment scripts for cloud source builds without local Redis, automated end-to-end Playwright browser tests for the full UI journey, and expanded framework presets (e.g., SvelteKit static adapter, Hugo/Eleventy). |

---

## ⚠️ Known Limitations

1. **Static & Client-Rendered Scope:** QuantumHost is designed strictly for static HTML/CSS/JS bundles and client-rendered/static-exported builds (`Vite`, `React`, `Astro`, `Next.js` with `output: 'export'`). Persistent server-side Node runtimes (SSR Next.js, Express, Fastify) are intentionally rejected during validation.
2. **Source Builds Need a Running Worker:** Pure pre-built HTML/CSS/JS and pre-built `dist/` uploads deploy immediately on serverless hosting. Source-code uploads requiring `npm ci` + `npm run build` require a live Redis instance (`REDIS_URL`) and running BullMQ worker (`npm run worker:dev`).
3. **Upload & Artifact Bounds:** Upload archives are capped at **50 MiB** (matching Supabase free-tier object limits), extracted size at **100 MiB**, and file count at **5,000 files**. Cloudflare Pages adapter imposes Cloudflare's 25 MiB per-file limit.
4. **Supabase Free-Tier Email Rate Limits:** Supabase's default built-in SMTP limits verification/reset emails (~2 emails/hour). Configuring a custom SMTP provider (such as Resend or SendGrid) in Supabase Auth is recommended for active multi-user testing.
5. **Custom Domain DNS Prerequisites:** Custom domains require domain DNS control for `TXT` + `CNAME` verification, and automated edge TLS termination requires `cloudflare-saas` (`CLOUDFLARE_ZONE_ID`).
6. **AI Features Require an API Key:** Deployment Copilot diagnostics and chat require either a server-side `AI_API_KEY` or a user-supplied key in **Settings**.

---

## 🏆 Why QuantumHost Deserves Attention

> *"What if deploying a frontend website could be as effortless as dropping a folder—while still giving developers the pre-flight intelligence, live pipeline telemetry, uptime probes, and AI error triage usually reserved for complex DevOps platforms?"*

### Why It Matters

- **Innovation:** Rather than stopping at "drag a ZIP and get a URL," QuantumHost pairs upload-first simplicity with five operational pillars (**Deploy Intelligence**, **Deployment Timeline**, **Live Health Monitor**, **Resource Transparency**, and **Deployment Copilot**) inside a unified dark control plane.
- **Technical Depth:** Under the hood, QuantumHost solves real infrastructure engineering problems—direct-to-storage signed upload URLs that bypass 4.5 MB serverless limits, Zip-Slip & zip-bomb sanitization, an enforced PostgreSQL state-machine trigger for deployments, HMAC-authenticated pre-release verification, AES-256-GCM secret management with log redaction, SSRF-hardened health checks, and multi-adapter edge hosting.
- **Real-World Impact:** Removes repository & DevOps setup overhead for students, first-time web developers, freelancers, and rapid prototype builders, turning static sites and frontend builds into inspectable, monitorable production deployments in minutes.

---

## 🤝 Contributing

Contributions, bug reports, and architecture suggestions are welcome:

1. **Fork** the repository on GitHub.
2. **Create a feature branch:** `git checkout -b feat/your-improvement`
3. **Make your changes** and ensure `npm run typecheck`, `npm run lint`, and `npm test` pass cleanly.
4. **Commit** with clear, descriptive messages and **open a Pull Request** explaining the motivation and verification performed.

To report a bug or request a feature, open an issue in the repository with reproduction steps.

---

## 📜 License and Acknowledgments

- **License:** No `LICENSE` file is currently included in this repository. All rights remain reserved by the repository author until an explicit license is added.
- **Built With:** [Next.js](https://nextjs.org/), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS](https://tailwindcss.com/), [Supabase](https://supabase.com/), [BullMQ](https://docs.bullmq.io/), [fflate](https://github.com/101arrowz/fflate), [Framer Motion](https://www.framer.com/motion/), [Radix UI](https://www.radix-ui.com/), [Lucide Icons](https://lucide.dev/), [Vitest](https://vitest.dev/), and [Cloudflare](https://www.cloudflare.com/) APIs.

---

## 📬 Contact and Project Information

- **Repository:** [github.com/Pratik-dotcom-11/QuantumHost](https://github.com/Pratik-dotcom-11/QuantumHost)
- **Maintainer:** [@Pratik-dotcom-11](https://github.com/Pratik-dotcom-11)
- **Live Public Demo:** Not currently published as an open unauthenticated demo; follow [Getting Started](#-getting-started) to run and evaluate the full platform locally against Supabase.

---

<div align="center">
  <strong>QuantumHost — Deploy Beyond Limits.</strong>
</div>
