-- ============================================================================
-- 20261214_app_backup_versions.sql
-- Versioned, verifiable cloud backups.
--
-- Forward-only and non-destructive:
--   * The legacy single-row `public.app_backups` table is kept untouched as a
--     fallback while clients roll over to the new table.
--   * Each row is an immutable version for one user with checksum, record
--     counts, schema version and size, so a restore can be verified before it
--     touches local data.
--   * RLS keeps every version scoped to its owner (auth.uid()).
--   * Retention: keep the newest 20 versions per user via
--     `prune_app_backup_versions`.
-- ============================================================================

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

-- Deletes versions older than the newest `p_keep` for the calling user.
-- SECURITY INVOKER keeps RLS in force; the explicit auth.uid() check rejects
-- attempts to prune another account's history.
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
      AND r.rn > GREATEST(COALESCE(p_keep, 20), 1)
    RETURNING 1
  )
  SELECT count(*)::integer INTO removed FROM doomed;

  RETURN removed;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_app_backup_versions(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_app_backup_versions(uuid, integer) TO authenticated;
