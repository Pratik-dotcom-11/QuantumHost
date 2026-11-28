# QuantumHost REST API Documentation

All authenticated endpoints require a valid Supabase Auth cookie session (enforced via `requireApiUser`). Error responses include `{ error: string }` and HTTP status `400`, `401`, `403`, `404`, `422`, `429`, or `503`.

## Authentication & Profile

- `GET /api/auth/google/check` — Checks live Supabase Auth Google provider readiness (`{ configured, authorizeUrl, reason }`).
- `GET /auth/callback` — Exchanges Supabase OAuth PKCE `code` for an authenticated session cookie and redirects to a sanitized internal path.
- `GET /api/profile` / `PATCH /api/profile` — Reads or updates user display name (`profiles.full_name`).
- `DELETE /api/profile` — Permanently deletes the authenticated user (`auth.admin.deleteUser`), cascading projects, uploads, domains, and deployments.

## Uploads & Validation

- `GET /api/uploads?projectId=<uuid>` — Lists recent `project_uploads` records owned by the user.
- `POST /api/uploads` (`multipart/form-data`) — Accepts `.zip` archive (`file`), `sourceType` (`zip` | `folder`), optional `projectId`, and optional `projectName`. Verifies ZIP magic bytes, strips single wrapper directory, blocks Zip-Slip paths, classifies project (`pre_built_static` | `source_code` | `invalid`), provisions project + default uptime monitor if creating new, stores raw archive in `uploads`, and returns `{ upload, project, validation }`.

## Projects & Environment Variables

- `GET /api/projects` — Lists user projects.
- `POST /api/projects` — Creates a manual project (`{ name, framework, rootDirectory, installCommand, buildCommand, outputDirectory, nodeVersion }`).
- `GET /api/projects/[id]` / `PATCH /api/projects/[id]` / `DELETE /api/projects/[id]` — Reads, updates build config, or deletes a project.
- `POST /api/projects/[id]/analyze` — Runs Deploy Intelligence readiness checks using latest `project_uploads` metadata or project configuration.
- `GET /api/projects/[id]/env` / `POST /api/projects/[id]/env` / `DELETE /api/projects/[id]/env?varId=<uuid>` — Manages AES-256-GCM encrypted build variables.

## Deployments & Rollbacks

- `GET /api/deployments` — Lists deployments.
- `POST /api/deployments` — Creates a deployment for `{ projectId, uploadId?, environment, sourceLabel?, triggerSource? }`. Pre-built static uploads execute directly via object storage validation; source-code uploads dispatch to BullMQ workers.
- `GET /api/deployments/[id]` — Fetches deployment record + paginated logs (`?afterSeq=`).
- `DELETE /api/deployments/[id]` — Cancels an active deployment (`queued` / `validating` / `building` / etc.).
- `POST /api/deployments/[id]/rollback` — Atomically switches `projects.active_deployment_id` after verifying target deployment status is `ready` and entry HTML exists in storage.

## Domains, Monitoring, Usage & AI

- `GET /api/domains` / `POST /api/domains` / `POST /api/domains/[id]/verify` / `DELETE /api/domains?id=<uuid>`
- `GET /api/monitoring` / `POST /api/monitoring` / `POST /api/monitoring/check` / `POST /api/monitoring/cron`
- `GET /api/usage` — Aggregated build seconds, storage bytes, origin bandwidth bytes, HTTP requests, and AI tokens.
- `GET /api/ai/config` / `PUT /api/ai/config` — Manages encrypted BYOK AI provider credentials.
- `POST /api/ai/diagnose` — Runs root-cause failure diagnosis for a failed deployment.
- `POST /api/ai/copilot` — Answers operational questions grounded in user telemetry and deployment logs.
- `GET /api/health` — Public health status endpoint returning DB & infrastructure readiness.
