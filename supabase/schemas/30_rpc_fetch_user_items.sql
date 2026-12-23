CREATE OR REPLACE FUNCTION public.fetch_user_items(
  p_user_id UUID,
  p_language_id INTEGER,
  p_last_synced_at TIMESTAMPTZ,
  p_sync_until TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  item_id INTEGER,
  user_id UUID,
  language_id INTEGER,
  czech TEXT,
  czech_description TEXT,
  target_text TEXT,
  pronunciation TEXT,
  audio TEXT,
  is_vocabulary BOOLEAN,
  is_source_to_target_enabled BOOLEAN,
  is_target_to_source_enabled BOOLEAN,
  sort_order INTEGER,
  curriculum_sort_path INTEGER[],
  note_id INTEGER,
  progress_source_to_target INTEGER,
  progress_target_to_source INTEGER,
  started_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  next_at_source_to_target TIMESTAMPTZ,
  next_at_target_to_source TIMESTAMPTZ,
  mastered_at_source_to_target TIMESTAMPTZ,
  mastered_at_target_to_source TIMESTAMPTZ,
  lesson_id INTEGER
)
LANGUAGE plpgsql
SET search_path TO public
AS $$
BEGIN
  PERFORM public.require_auth_user_id_match(p_user_id);

  RETURN QUERY
  SELECT
    i.id AS item_id,
    p_user_id AS user_id,
    le.language_id,
    i.czech,
    i.czech_description,
    i.target_text,
    i.pronunciation,
    i.audio,
    i.is_vocabulary,
    i.is_source_to_target_enabled,
    i.is_target_to_source_enabled,
    i.sort_order,
    ARRAY[lv.sort_order, le.sort_order, i.sort_order]::INTEGER[]
      AS curriculum_sort_path,
    i.note_id,
    COALESCE(ui.progress_source_to_target, 0) AS progress_source_to_target,
    COALESCE(ui.progress_target_to_source, 0) AS progress_target_to_source,
    ui.started_at,
    COALESCE(ui.updated_at, i.updated_at) AS updated_at,
    i.deleted_at,
    ui.next_at_source_to_target,
    ui.next_at_target_to_source,
    ui.mastered_at_source_to_target,
    ui.mastered_at_target_to_source,
    i.lesson_id
  FROM public.items i
  JOIN public.lessons le
    ON le.id = i.lesson_id
  JOIN public.levels lv
    ON lv.id = le.level_id
  LEFT JOIN public.user_items ui
    ON ui.item_id = i.id
    AND ui.user_id = p_user_id
  WHERE le.language_id = p_language_id
    AND GREATEST(
      COALESCE(ui.updated_at, public.rpc_min_timestamptz()),
      i.updated_at,
      le.updated_at,
      lv.updated_at
    ) > COALESCE(p_last_synced_at, public.rpc_min_timestamptz())
    AND (
      p_sync_until IS NULL
      OR GREATEST(
        COALESCE(ui.updated_at, public.rpc_min_timestamptz()),
        i.updated_at,
        le.updated_at,
        lv.updated_at
      ) <= p_sync_until
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fetch_user_items(UUID, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fetch_user_items(UUID, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ)
  TO authenticated;
