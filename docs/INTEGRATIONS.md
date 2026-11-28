# QuantumHost — External Integrations & Provider Selection

See [PROVIDER_RESEARCH.md](PROVIDER_RESEARCH.md) for the full hosting & storage evaluation.

| Subsystem | Selected Provider(s) | Credentials |
| :--- | :--- | :--- |
| **Authentication & Database** | **Supabase** (`Auth`, `PostgreSQL 17 + RLS`, `Realtime`, `Storage`) | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| **Google OAuth** | **Google Identity via Supabase Auth** | Configured in Supabase Dashboard → Authentication → Providers → Google |
| **Source Build Queue** | **Redis + BullMQ** (optional; only for compiling `source_code` uploads) | `REDIS_URL` |
| **Artifact Object Storage** | **Cloudflare R2 / AWS S3**, **Supabase Storage**, or **Local FS** | `ARTIFACT_STORAGE_PROVIDER`, optional `S3_*` |
| **Static Edge Hosting** | **QuantumHost Edge**, **Cloudflare for SaaS**, or **Cloudflare Pages Direct Upload** | `HOSTING_PROVIDER`, optional `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ZONE_ID` |
| **AI Build Diagnostics** | **Google Gemini**, **OpenAI**, **Anthropic**, or **OpenAI-Compatible** | `AI_PROVIDER`, `AI_MODEL`, `AI_API_KEY` |
