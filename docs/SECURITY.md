# Security Architecture

QuantumHost enforces strict tenant isolation, safe archive ingestion, sandboxed source builds, and encrypted credential storage.

## 1. Authentication & Row Level Security
- **Google OAuth & Session Tokens**: Powered by `@supabase/ssr` and Supabase Auth PKCE exchange (`/auth/callback`). All OAuth callbacks pass through `sanitizeRelativeRedirectPath` (`src/lib/security/redirect.ts`) to prevent open-redirect vulnerabilities.
- **Database Ownership**: Every table in `public` has Row Level Security (RLS) enabled with policies enforcing `auth.uid() = user_id` (or `id = auth.uid()` for `profiles`).
- **Key Hygiene**: `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, Cloudflare tokens, R2 credentials, and `AI_API_KEY` are strictly server-only and never serialized to client bundles.

## 2. Archive Upload & Path Traversal Protection (`src/lib/uploads/archive.ts`)
- **Magic-Byte Verification**: Server validates `.zip` headers (`PK\x03\x04` / `PK\x05\x06`) before decompression rather than trusting filename extensions or MIME headers.
- **Zip-Slip Guard**: `sanitizeArchiveEntryPath` rejects null bytes, leading slashes, Windows drive prefixes (`C:`), `.` and `..` segments, and symlinks (`fs.readdir` / `entry.isSymbolicLink()` skips symlinks during walks).
- **Zip-Bomb Caps**: Enforces 50 MiB compressed archive limit, 100 MiB total decompressed limit, and 5,000 file-count ceiling before writing files.

## 3. Isolated Untrusted Build Execution
- **Never Run User Code on Control Plane**: The Next.js control plane never executes `npm install` or `npm run build` on uploaded archives.
- **Pre-Built Static Separation**: Static HTML/CSS/JS bundles (`upload_kind = "pre_built_static"`) skip command execution completely and transfer sanitized static bytes straight into object storage.
- **Worker Sandbox (`src/lib/worker/build-runner.ts`)**: Source builds execute inside ephemeral worker directories (`os.tmpdir()/qh-builds/<deploymentId>`), strip sensitive server env vars (`SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_MASTER_KEY`, `REDIS_URL`, `S3_*`, `CLOUDFLARE_*`, `AI_API_KEY`), enforce `BUILD_TIMEOUT_MS` process-tree kills, redact injected env secrets from all persisted log lines, and support containerized `--network=none` / `--cap-drop=ALL` execution when `DOCKER_ISOLATION=true`.

## 4. Cryptography, SSRF & Rate Limiting
- **AES-256-GCM Secret Vault (`src/lib/crypto.ts`)**: Encrypts all project environment variables and BYOK LLM keys with random 96-bit IVs and authentication tags (`iv:tag:ciphertext`).
- **SSRF Protection (`src/lib/security/url-safety.ts`)**: Monitoring probes and custom AI base URLs resolve DNS and block IPv4/IPv6 loopback, link-local, RFC1918 private networks, and cloud metadata IPs (`169.254.169.254`).
- **API Rate Limiting (`src/lib/security/rate-limit.ts`)**: Sliding-window per-user/IP rate limits protect uploads, deployments, AI endpoints, and monitoring probes with `429 Retry-After` headers.
