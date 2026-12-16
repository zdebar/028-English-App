BEGIN;

CREATE TEMP TABLE merged_user_lessons ON COMMIT DROP AS
SELECT
  user_id,
  lesson_id,
  MIN(started_at) AS started_at,
  MIN(completed_at) FILTER (WHERE completed_at IS NOT NULL) AS completed_at,
  MAX(updated_at) AS updated_at
FROM public.user_lessons
GROUP BY user_id, lesson_id;

ALTER TABLE public.user_lessons
  DROP CONSTRAINT IF EXISTS user_lessons_pkey;

DELETE FROM public.user_lessons;

INSERT INTO public.user_lessons (user_id, lesson_id, started_at, completed_at, updated_at)
SELECT user_id, lesson_id, started_at, completed_at, updated_at
FROM merged_user_lessons;

ALTER TABLE public.user_lessons
  ADD CONSTRAINT user_lessons_pkey PRIMARY KEY (user_id, lesson_id);

CREATE OR REPLACE FUNCTION public.fetch_user_lessons(
  p_user_id UUID,
  p_last_synced_at TIMESTAMPTZ,
  p_sync_until TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  user_id UUID,
  lesson_id INTEGER,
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
  WHERE GREATEST(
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

REVOKE EXECUTE ON FUNCTION public.fetch_user_lessons(UUID, TIMESTAMPTZ, TIMESTAMPTZ)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fetch_user_lessons(UUID, TIMESTAMPTZ, TIMESTAMPTZ)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_user_lessons(p_user_lessons JSONB)
RETURNS VOID
LANGUAGE plpgsql
SET search_path TO public
AS $$
DECLARE
  v_auth_user_id UUID;
BEGIN
  IF p_user_lessons IS NULL OR p_user_lessons = '[]'::JSONB THEN
    RETURN;
  END IF;

  v_auth_user_id := public.require_auth_user_id();

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_user_lessons) AS entry(user_id UUID, started_at TIMESTAMPTZ)
    WHERE entry.user_id IS DISTINCT FROM v_auth_user_id
       OR entry.started_at IS NULL
  ) THEN
    RAISE EXCEPTION 'User lesson payload must belong to auth.uid() and include started_at';
  END IF;

  INSERT INTO public.user_lessons AS current_lesson (
    user_id,
    lesson_id,
    started_at,
    completed_at,
    updated_at
  )
  SELECT
    entry.user_id,
    entry.lesson_id,
    entry.started_at,
    entry.completed_at,
    entry.updated_at
  FROM jsonb_to_recordset(p_user_lessons) AS entry(
    user_id UUID,
    lesson_id INTEGER,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
  )
  JOIN public.lessons AS lesson ON lesson.id = entry.lesson_id
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    started_at = LEAST(current_lesson.started_at, EXCLUDED.started_at),
    completed_at = LEAST(current_lesson.completed_at, EXCLUDED.completed_at),
    updated_at = GREATEST(current_lesson.updated_at, EXCLUDED.updated_at)
  WHERE EXCLUDED.updated_at > current_lesson.updated_at
     OR EXCLUDED.started_at < current_lesson.started_at
     OR (current_lesson.completed_at IS NULL AND EXCLUDED.completed_at IS NOT NULL);
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_fetch_user_lessons(
  p_user_id UUID,
  p_last_synced_at TIMESTAMPTZ,
  p_user_lessons JSONB DEFAULT '[]'::JSONB,
  p_sync_until TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  user_id UUID,
  lesson_id INTEGER,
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
  PERFORM public.upsert_user_lessons(p_user_lessons);

  RETURN QUERY
  SELECT *
  FROM public.fetch_user_lessons(p_user_id, p_last_synced_at, p_sync_until);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_user_lessons(JSONB) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.upsert_fetch_user_lessons(
  UUID, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_user_lessons(JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_fetch_user_lessons(
  UUID, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) TO authenticated;

COMMIT;
