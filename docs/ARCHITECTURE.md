# QuantumHost System Architecture

QuantumHost is a frontend hosting and drag-and-drop deployment platform organized into four separated planes:

```
Browser (Next.js App Router)
  ├── Google OAuth (Supabase Auth) & Email Auth (/login, /register, /auth/callback)
  ├── Drag-and-Drop Folder/ZIP Packager (fflate -> POST /api/uploads)
  └── Real-Time Deployment Console (/projects, /deployments/[id], /domains, /monitoring, /usage, /copilot)
        │
        ▼
Control Plane (Next.js Route Handlers + src/proxy.ts)
  ├── Validation Classifier (src/lib/validation/project-validator.ts)
  ├── AES-256-GCM Secret Vault (src/lib/crypto.ts)
  ├── Queue Producer (BullMQ -> Redis) for source builds
  └── Direct Static Pipeline (pre_built_static -> Storage -> Edge Verification)
        │
        ▼
Isolated Execution & Storage Plane
  ├── BullMQ Worker Sandbox (worker/index.ts + src/lib/worker/build-runner.ts)
  │     └── Isolated os.tmpdir()/qh-builds/<deploymentId>, optional DOCKER_ISOLATION=true
  └── Storage Adapter (local | Cloudflare R2 / S3 | Supabase Storage)
        │
        ▼
Edge Hosting & Verification Plane (src/lib/deployments/hosting-adapter.ts)
  ├── quantumhost-edge (/sites/<slug>, /d/<deploymentId>, wildcard/custom domain proxy)
  ├── cloudflare-saas (Cloudflare Custom Hostnames + SSL verification)
  └── cloudflare-pages (Cloudflare Pages Direct Upload API v4)
```

## Key Architectural Principles

1. **Zero GitHub Dependency**: Users authenticate with Google or Email and deploy directly via folder drag-and-drop or `.zip` uploads (`project_uploads`).
2. **Untrusted Code Isolation**: Next.js web routes never run user build scripts (`npm install` / `npm run build`). Pre-built static websites transfer verified sanitized files straight to storage; framework source uploads execute inside isolated BullMQ worker sandboxes.
3. **10-State Verified Deployment Lifecycle**:
   `queued` → `validating` → `initializing` → `building` → `uploading` → `deploying` → `verifying` → `ready` (or `failed` / `cancelled`).
   Live production traffic (`projects.active_deployment_id`) promotes only after artifact verification succeeds.
4. **Database Ownership & Multi-Tenant Edge Routing**: Every table enforces `auth.uid() = user_id` via Supabase RLS. Anonymous visitors reach deployed websites through the security-definer `published_routes` lookup or explicit `/sites/[slug]` and `/d/[deploymentId]` route handlers.
