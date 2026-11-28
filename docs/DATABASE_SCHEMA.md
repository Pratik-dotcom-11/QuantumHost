# Database Schema (`public`)

QuantumHost runs on Supabase PostgreSQL 17 with Row Level Security (RLS) enabled across every user-owned table. The authoritative SQL migrations live in `supabase/migrations/`, ending with [`202611280007_rebuild_upload_platform.sql`](../supabase/migrations/202611280007_rebuild_upload_platform.sql).

## Core Tables

| Table | Purpose | Ownership / Key Columns |
| :--- | :--- | :--- |
| `profiles` | Authenticated workspace identity synced by trigger from `auth.users` | `id` (PK -> `auth.users`), `email`, `full_name`, `avatar_url`, `plan` |
| `projects` | Deployable frontend project configurations and active production pointer | `id`, `user_id`, `name`, `slug` (unique), `framework`, `root_directory`, `install_command`, `build_command`, `output_directory`, `node_version`, `active_deployment_id` |
| `project_uploads` | Uploaded ZIP/folder archives packaged for validation and builds | `id`, `user_id`, `project_id`, `source_type` (`zip`\|`folder`), `original_filename`, `storage_provider`, `storage_key`, `archive_size_bytes`, `file_count`, `detected_framework`, `upload_kind` (`pre_built_static`\|`source_code`\|`invalid`), `validation_summary` |
| `deployments` | Immutable deployment execution records with strict 10-state machine | `id`, `project_id`, `user_id`, `upload_id`, `deployment_number` (trigger monotonic), `status`, `environment`, `trigger_source`, `source_label`, `artifact_storage_provider`, `artifact_key`, `artifact_size_bytes`, `build_duration_ms`, `hosting_provider`, `preview_url`, `production_url`, `verified_at` |
| `deployment_logs` | Ordered build & deploy console lines streamed via Supabase Realtime | `id`, `deployment_id`, `project_id`, `user_id`, `seq`, `level`, `stage`, `message` |
| `project_env_vars` | AES-256-GCM encrypted project environment variables | `id`, `project_id`, `user_id`, `key`, `encrypted_value`, `environment`, `is_secret` |
| `custom_domains` | Verified custom hostnames and Cloudflare TLS tracking | `id`, `project_id`, `user_id`, `domain`, `verification_status`, `ssl_status`, `https_verified`, `verification_token` |
| `uptime_monitors` & `uptime_checks` | Live HTTP health probes and latency history | `monitor_id`, `status`, `http_status`, `latency_ms`, `checked_at` |
| `resource_usage_events` | Metered build compute, storage bytes, origin bandwidth, HTTP requests, AI tokens | `user_id`, `project_id`, `deployment_id`, `metric_type`, `value`, `unit` |
| `ai_configurations` & `ai_analyses` | Encrypted BYOK LLM credentials and persisted deployment failure analyses | `provider`, `model`, `encrypted_api_key`, `summary`, `findings` |
| `published_routes` | Synced public lookup view/table mapping `slug` -> active `artifact_key` | `slug`, `project_id`, `active_deployment_id`, `artifact_storage_provider`, `artifact_key` |

## Removed GitHub Schema Objects

Migration `202611280007_rebuild_upload_platform.sql` drops:
- `github_connections` table
- `github_webhook_deliveries` table
- `projects.repo_full_name`, `projects.repo_url`, `projects.default_branch`, `projects.auto_deploy`, `projects.webhook_secret_encrypted`
- `deployments.git_branch`, `deployments.git_commit_sha`, `deployments.git_commit_message`

And creates private storage bucket `uploads` for raw source archives alongside existing `deployments` artifact storage.
