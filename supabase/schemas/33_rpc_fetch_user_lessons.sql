CREATE OR REPLACE FUNCTION public.fetch_user_lessons(
  p_user_id UUID,
  p_language_id INTEGER,
  p_last_synced_at TIMESTAMPTZ,
  p_sync_until TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  user_id UUID,
  lesson_id INTEGER,
  language_id INTEGER,
  name TEXT,
  note TEXT,
  level_id INTEGER,
  group_id INTEGER,
  sort_order INTEGER,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SET search_path TO public
AS $$
BEGIN
  PERFORM public.require_auth_user_id_match(p_user_id);

  RETURN QUERY
  SELECT
    p_user_id,
    lesson.id,
    lesson.language_id,
    lesson.name,
    lesson.note,
    lesson.level_id,
    lesson.group_id,
    lesson.sort_order,
    user_lesson.started_at,
    user_lesson.completed_at,
    GREATEST(
      COALESCE(user_lesson.updated_at, public.rpc_min_timestamptz()),
      lesson.updated_at
    ),
    lesson.deleted_at
  FROM public.lessons AS lesson
  LEFT JOIN public.user_lessons AS user_lesson
    ON user_lesson.lesson_id = lesson.id
    AND user_lesson.user_id = p_user_id
  WHERE lesson.language_id = p_language_id
    AND GREATEST(
      COALESCE(user_lesson.updated_at, public.rpc_min_timestamptz()),
      lesson.updated_at
    ) > COALESCE(p_last_synced_at, public.rpc_min_timestamptz())
    AND (
      p_sync_until IS NULL
      OR GREATEST(
        COALESCE(user_lesson.updated_at, public.rpc_min_timestamptz()),
        lesson.updated_at
      ) <= p_sync_until
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.fetch_user_lessons(UUID, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fetch_user_lessons(UUID, INTEGER, TIMESTAMPTZ, TIMESTAMPTZ)
  TO authenticated;
