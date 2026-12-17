-- ============================================================================
-- 20261217_sync_schema_repair.sql
-- Forward-only, idempotent repair for schema drift found between the deployed
-- Supabase project and the client payload contract:
--   * sessions.book was missing in production (session pushes lost the field)
--   * exams.sheet was missing (exams with a timed answer sheet were rejected)
--   * app_backup_versions was missing (versioned cloud backups fell back to the
--     legacy single-row table)
-- Nothing is dropped or rewritten; existing rows and RLS policies are kept.
-- ============================================================================

ALTER TABLE public.sessions ADD COLUMN IF NOT EXISTS book text;
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS sheet jsonb;

CREATE TABLE IF NOT EXISTS public.app_backup_versions (
  id text PRIMARY KEY,
  user_id uuid NOT NULL,
  device_id text,
  created_at bigint NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  schema_version integer NOT NULL DEFAULT 2,
  checksum text NOT NULL,
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  size_bytes bigint NOT NULL DEFAULT 0,
  backup_type text NOT NULL DEFAULT 'nightly',
  data jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS app_backup_versions_user_created_idx
  ON public.app_backup_versions (user_id, created_at DESC);

ALTER TABLE public.app_backup_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "App Backup Versions owner" ON public.app_backup_versions;
CREATE POLICY "App Backup Versions owner" ON public.app_backup_versions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.prune_app_backup_versions(
  p_user_id uuid,
  p_keep integer DEFAULT 20
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  removed integer := 0;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  WITH ranked AS (
    SELECT id,
           row_number() OVER (ORDER BY created_at DESC, id DESC) AS rn
    FROM public.app_backup_versions
    WHERE user_id = p_user_id
  ),
  doomed AS (
    DELETE FROM public.app_backup_versions v
    USING ranked r
    WHERE v.id = r.id
      AND v.user_id = p_user_id
      AND r.rn > GREATEST(COALESCE(p_keep, 20), 20)
      AND v.created_at < extract(epoch FROM (now() - interval '7 days')) * 1000
    RETURNING 1
  )
  SELECT count(*)::integer INTO removed FROM doomed;

  RETURN removed;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_app_backup_versions(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_app_backup_versions(uuid, integer) TO authenticated;
