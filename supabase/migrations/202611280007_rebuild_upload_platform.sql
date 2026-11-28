-- Complete Rebuild Migration: Remove GitHub Integration, Add Project Uploads,
-- and Enforce Drag-and-Drop Deployment Lifecycle

-- 1. Drop obsolete GitHub integration tables
DROP TABLE IF EXISTS public.github_webhook_deliveries CASCADE;
DROP TABLE IF EXISTS public.github_connections CASCADE;

-- 2. Clean up GitHub-specific columns from projects while preserving project & deployment data
ALTER TABLE public.projects
  DROP COLUMN IF EXISTS github_connection_id,
  DROP COLUMN IF EXISTS repo_full_name,
  DROP COLUMN IF EXISTS repo_id,
  DROP COLUMN IF EXISTS repo_url,
  DROP COLUMN IF EXISTS default_branch,
  DROP COLUMN IF EXISTS auto_deploy,
  DROP COLUMN IF EXISTS webhook_id,
  DROP COLUMN IF EXISTS webhook_secret_encrypted;

-- 3. Create project_uploads table for ZIP / folder source archive metadata
CREATE TABLE IF NOT EXISTS public.project_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('zip', 'folder')),
  original_filename text NOT NULL,
  storage_provider text NOT NULL CHECK (storage_provider IN ('local', 's3', 'supabase')),
  storage_key text NOT NULL,
  archive_size_bytes bigint NOT NULL DEFAULT 0,
  file_count integer NOT NULL DEFAULT 0,
  detected_framework text NOT NULL DEFAULT 'static',
  upload_kind text NOT NULL CHECK (upload_kind IN ('pre_built_static', 'source_code', 'invalid')),
  validation_report jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS project_uploads_project_created_idx
  ON public.project_uploads (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS project_uploads_user_idx
  ON public.project_uploads (user_id);

ALTER TABLE public.project_uploads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS project_uploads_select_own ON public.project_uploads;
CREATE POLICY project_uploads_select_own ON public.project_uploads
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS project_uploads_insert_own ON public.project_uploads;
CREATE POLICY project_uploads_insert_own ON public.project_uploads
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS project_uploads_delete_own ON public.project_uploads;
CREATE POLICY project_uploads_delete_own ON public.project_uploads
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 4. Update deployments table to link uploads & remove GitHub metadata
ALTER TABLE public.deployments
  DROP COLUMN IF EXISTS git_branch,
  DROP COLUMN IF EXISTS git_commit_sha,
  DROP COLUMN IF EXISTS git_commit_message,
  DROP COLUMN IF EXISTS git_author,
  ADD COLUMN IF NOT EXISTS upload_id uuid REFERENCES public.project_uploads(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_label text;

CREATE INDEX IF NOT EXISTS deployments_upload_id_idx
  ON public.deployments (upload_id)
  WHERE upload_id IS NOT NULL;

-- Replace trigger_source constraint
DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.deployments'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%trigger_source%';

  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.deployments DROP CONSTRAINT %I', v_con);
  END IF;

  ALTER TABLE public.deployments
    ADD CONSTRAINT deployments_trigger_source_check
    CHECK (trigger_source IN ('upload', 'redeploy', 'rollback', 'api', 'manual'));
END $$;

-- Update deployments.status constraint to QUEUED -> VALIDATING -> INITIALIZING -> BUILDING -> UPLOADING -> DEPLOYING -> VERIFYING -> READY (+ FAILED, CANCELLED)
DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.deployments'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%status%';

  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.deployments DROP CONSTRAINT %I', v_con);
  END IF;

  ALTER TABLE public.deployments
    ADD CONSTRAINT deployments_status_check
    CHECK (status IN (
      'queued',
      'validating',
      'initializing',
      'building',
      'uploading',
      'deploying',
      'verifying',
      'ready',
      'failed',
      'cancelled'
    ));
END $$;

-- Update deployment_logs.stage constraint
DO $$
DECLARE
  v_con text;
BEGIN
  SELECT conname INTO v_con
  FROM pg_constraint
  WHERE conrelid = 'public.deployment_logs'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%stage%';

  IF v_con IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.deployment_logs DROP CONSTRAINT %I', v_con);
  END IF;

  ALTER TABLE public.deployment_logs
    ADD CONSTRAINT deployment_logs_stage_check
    CHECK (stage IN (
      'queue',
      'validate',
      'init',
      'install',
      'build',
      'upload',
      'deploy',
      'verify',
      'system'
    ));
END $$;

-- Enforce strict upload-based deployment lifecycle transitions at the database layer
CREATE OR REPLACE FUNCTION public.validate_deployment_status_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status IN ('ready', 'failed', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid deployment state transition from terminal state % to %', OLD.status, NEW.status;
  END IF;

  IF NEW.status IN ('failed', 'cancelled') THEN
    RETURN NEW;
  END IF;

  IF (OLD.status = 'queued' AND NEW.status IN ('validating', 'initializing'))
     OR (OLD.status = 'validating' AND NEW.status IN ('initializing', 'uploading'))
     OR (OLD.status = 'initializing' AND NEW.status IN ('building', 'uploading'))
     OR (OLD.status = 'building' AND NEW.status = 'uploading')
     OR (OLD.status = 'uploading' AND NEW.status IN ('deploying', 'ready'))
     OR (OLD.status = 'deploying' AND NEW.status IN ('verifying', 'ready'))
     OR (OLD.status = 'verifying' AND NEW.status = 'ready') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid deployment state transition from % to %', OLD.status, NEW.status;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.validate_deployment_status_transition() FROM PUBLIC, anon, authenticated;

-- 5. Create private Supabase Storage bucket for uploaded source archives
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('uploads', 'uploads', false, 52428800)
ON CONFLICT (id) DO NOTHING;
