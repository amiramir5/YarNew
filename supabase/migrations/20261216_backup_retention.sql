CREATE OR REPLACE FUNCTION public.prune_app_backup_versions(p_user_id uuid, p_keep integer DEFAULT 20)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE removed integer;
BEGIN
  IF auth.uid() IS NULL OR p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  WITH ranked AS (
    SELECT id, row_number() OVER (ORDER BY created_at DESC, id DESC) AS rn
    FROM public.app_backup_versions WHERE user_id = p_user_id
  )
  DELETE FROM public.app_backup_versions v USING ranked r
  WHERE v.id=r.id AND v.user_id=p_user_id AND r.rn>greatest(p_keep,20)
    AND v.created_at < extract(epoch FROM (now()-interval '7 days'))*1000;
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_app_backup_versions(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_app_backup_versions(uuid, integer) TO authenticated;
