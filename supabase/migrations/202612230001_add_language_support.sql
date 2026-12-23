BEGIN;

CREATE TABLE IF NOT EXISTS public.languages (
  language_id SERIAL PRIMARY KEY,
  language_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL CHECK (sort_order >= 1),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  CONSTRAINT languages_sort_order_key UNIQUE (sort_order) DEFERRABLE INITIALLY DEFERRED
);

INSERT INTO public.languages (language_code, name, sort_order)
VALUES ('en', 'Angličtina', 1)
ON CONFLICT (language_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_languages (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  language_id INTEGER NOT NULL REFERENCES public.languages(language_id) ON DELETE RESTRICT,
  started_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, language_id)
);

ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS language_id INTEGER;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS language_id INTEGER;
ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS language_id INTEGER;
ALTER TABLE public.group_items ADD COLUMN IF NOT EXISTS language_id INTEGER;
ALTER TABLE public.group_relations ADD COLUMN IF NOT EXISTS language_id INTEGER;

UPDATE public.groups SET language_id = (SELECT language_id FROM public.languages WHERE language_code = 'en')
WHERE language_id IS NULL;
UPDATE public.lessons SET language_id = (SELECT language_id FROM public.languages WHERE language_code = 'en')
WHERE language_id IS NULL;
UPDATE public.notes SET language_id = (SELECT language_id FROM public.languages WHERE language_code = 'en')
WHERE language_id IS NULL;
UPDATE public.group_items membership
SET language_id = curriculum.language_id
FROM public.groups curriculum
WHERE membership.group_id = curriculum.id AND membership.language_id IS NULL;
UPDATE public.group_relations relation
SET language_id = parent.language_id
FROM public.groups parent
WHERE relation.parent_group_id = parent.id AND relation.language_id IS NULL;

ALTER TABLE public.groups ALTER COLUMN language_id SET NOT NULL;
ALTER TABLE public.lessons ALTER COLUMN language_id SET NOT NULL;
ALTER TABLE public.notes ALTER COLUMN language_id SET NOT NULL;
ALTER TABLE public.group_items ALTER COLUMN language_id SET NOT NULL;
ALTER TABLE public.group_relations ALTER COLUMN language_id SET NOT NULL;

ALTER TABLE public.groups
  ADD CONSTRAINT groups_language_id_fkey FOREIGN KEY (language_id)
    REFERENCES public.languages(language_id) ON DELETE RESTRICT;
ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_language_id_fkey FOREIGN KEY (language_id)
    REFERENCES public.languages(language_id) ON DELETE RESTRICT;
ALTER TABLE public.notes
  ADD CONSTRAINT notes_language_id_fkey FOREIGN KEY (language_id)
    REFERENCES public.languages(language_id) ON DELETE RESTRICT;
ALTER TABLE public.group_items
  ADD CONSTRAINT group_items_language_id_fkey FOREIGN KEY (language_id)
    REFERENCES public.languages(language_id) ON DELETE RESTRICT;
ALTER TABLE public.group_relations
  ADD CONSTRAINT group_relations_language_id_fkey FOREIGN KEY (language_id)
    REFERENCES public.languages(language_id) ON DELETE RESTRICT;

ALTER TABLE public.items RENAME COLUMN english TO target_text;
ALTER TABLE public.items RENAME COLUMN is_cz_to_en_enabled TO is_source_to_target_enabled;
ALTER TABLE public.items RENAME COLUMN is_en_to_cz_enabled TO is_target_to_source_enabled;
ALTER TABLE public.items ALTER COLUMN target_text SET NOT NULL;

ALTER TABLE public.user_items RENAME COLUMN progress_cz_to_en TO progress_source_to_target;
ALTER TABLE public.user_items RENAME COLUMN progress_en_to_cz TO progress_target_to_source;
ALTER TABLE public.user_items RENAME COLUMN next_at_cz_to_en TO next_at_source_to_target;
ALTER TABLE public.user_items RENAME COLUMN next_at_en_to_cz TO next_at_target_to_source;
ALTER TABLE public.user_items RENAME COLUMN mastered_at_cz_to_en TO mastered_at_source_to_target;
ALTER TABLE public.user_items RENAME COLUMN mastered_at_en_to_cz TO mastered_at_target_to_source;

UPDATE public.items
SET audio = CASE
  WHEN audio IS NULL OR audio = '' OR audio LIKE '%/%' THEN audio
  ELSE 'en/' || audio
END,
updated_at = NOW();
UPDATE public.lessons SET updated_at = NOW();
UPDATE public.groups SET updated_at = NOW();
UPDATE public.notes SET updated_at = NOW();
UPDATE public.group_items SET updated_at = NOW();
UPDATE public.group_relations SET updated_at = NOW();

ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_name_key;
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_sort_order_key;
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_level_id_sort_order_key;
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_level_sort_order_key;
ALTER TABLE public.lessons
  ADD CONSTRAINT lessons_language_name_key UNIQUE (language_id, name),
  ADD CONSTRAINT lessons_language_level_sort_order_key
    UNIQUE (language_id, level_id, sort_order) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE public.notes DROP CONSTRAINT IF EXISTS notes_name_key;
ALTER TABLE public.notes DROP CONSTRAINT IF EXISTS notes_sort_order_key;
ALTER TABLE public.notes
  ADD CONSTRAINT notes_language_name_key UNIQUE (language_id, name),
  ADD CONSTRAINT notes_language_sort_order_key
    UNIQUE (language_id, sort_order) DEFERRABLE INITIALLY DEFERRED;

CREATE INDEX IF NOT EXISTS idx_user_languages_user_updated_at
  ON public.user_languages (user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_lessons_language_id ON public.lessons (language_id);
CREATE INDEX IF NOT EXISTS idx_groups_language_type_sort_order ON public.groups (language_id, type, sort_order);
CREATE INDEX IF NOT EXISTS idx_notes_language_id ON public.notes (language_id);
CREATE INDEX IF NOT EXISTS idx_group_items_language_id ON public.group_items (language_id);
CREATE INDEX IF NOT EXISTS idx_group_relations_language_id ON public.group_relations (language_id);

INSERT INTO public.user_languages (user_id, language_id, started_at, updated_at)
SELECT users.id, languages.language_id, NOW(), NOW()
FROM public.users users
CROSS JOIN public.languages languages
WHERE languages.language_code = 'en'
ON CONFLICT (user_id, language_id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_set_updated_at__languages ON public.languages;
CREATE TRIGGER trg_set_updated_at__languages BEFORE UPDATE ON public.languages
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_set_updated_at__user_languages ON public.user_languages;
CREATE TRIGGER trg_set_updated_at__user_languages BEFORE UPDATE ON public.user_languages
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION private.validate_lesson_language()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, private AS $$
DECLARE group_language_id INTEGER;
BEGIN
  IF NEW.group_id IS NULL THEN RETURN NEW; END IF;
  SELECT language_id INTO group_language_id FROM public.groups WHERE id = NEW.group_id;
  IF group_language_id IS DISTINCT FROM NEW.language_id THEN
    RAISE EXCEPTION 'Lesson and group must belong to the same language';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_lesson_language ON public.lessons;
CREATE TRIGGER trg_validate_lesson_language
BEFORE INSERT OR UPDATE OF language_id, group_id ON public.lessons
FOR EACH ROW EXECUTE FUNCTION private.validate_lesson_language();

CREATE OR REPLACE FUNCTION private.validate_item_language_links()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, private AS $$
DECLARE lesson_language_id INTEGER;
DECLARE note_language_id INTEGER;
BEGIN
  SELECT language_id INTO lesson_language_id FROM public.lessons WHERE id = NEW.lesson_id;
  IF NEW.note_id IS NOT NULL THEN
    SELECT language_id INTO note_language_id FROM public.notes WHERE id = NEW.note_id;
    IF note_language_id IS DISTINCT FROM lesson_language_id THEN
      RAISE EXCEPTION 'Item and note must belong to the same language';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_item_language_links ON public.items;
CREATE TRIGGER trg_validate_item_language_links
BEFORE INSERT OR UPDATE OF lesson_id, note_id ON public.items
FOR EACH ROW EXECUTE FUNCTION private.validate_item_language_links();

CREATE OR REPLACE FUNCTION private.validate_group_item_language()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, private AS $$
DECLARE group_language_id INTEGER;
DECLARE item_language_id INTEGER;
BEGIN
  SELECT language_id INTO group_language_id FROM public.groups WHERE id = NEW.group_id;
  SELECT lesson.language_id INTO item_language_id
  FROM public.items item JOIN public.lessons lesson ON lesson.id = item.lesson_id
  WHERE item.id = NEW.item_id;
  IF NEW.language_id IS DISTINCT FROM group_language_id OR NEW.language_id IS DISTINCT FROM item_language_id THEN
    RAISE EXCEPTION 'Group item, group, and item must belong to the same language';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_group_item_language ON public.group_items;
CREATE TRIGGER trg_validate_group_item_language
BEFORE INSERT OR UPDATE OF language_id, group_id, item_id ON public.group_items
FOR EACH ROW EXECUTE FUNCTION private.validate_group_item_language();

CREATE OR REPLACE FUNCTION private.validate_group_relation_language()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public, private AS $$
DECLARE parent_language_id INTEGER;
DECLARE child_language_id INTEGER;
BEGIN
  SELECT language_id INTO parent_language_id FROM public.groups WHERE id = NEW.parent_group_id;
  SELECT language_id INTO child_language_id FROM public.groups WHERE id = NEW.child_group_id;
  IF NEW.language_id IS DISTINCT FROM parent_language_id OR NEW.language_id IS DISTINCT FROM child_language_id THEN
    RAISE EXCEPTION 'Related groups must belong to the same language';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_group_relation_language ON public.group_relations;
CREATE TRIGGER trg_validate_group_relation_language
BEFORE INSERT OR UPDATE OF language_id, parent_group_id, child_group_id ON public.group_relations
FOR EACH ROW EXECUTE FUNCTION private.validate_group_relation_language();

DROP FUNCTION IF EXISTS public.upsert_fetch_user_items(UUID, TIMESTAMPTZ, JSONB, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.fetch_user_items(UUID, TIMESTAMPTZ, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.upsert_user_items(JSONB);
DROP FUNCTION IF EXISTS public.upsert_fetch_user_lessons(UUID, TIMESTAMPTZ, JSONB, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.fetch_user_lessons(UUID, TIMESTAMPTZ, TIMESTAMPTZ);
DROP FUNCTION IF EXISTS public.upsert_user_lessons(JSONB);

REVOKE ALL PRIVILEGES ON TABLE public.languages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.languages TO authenticated;
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.languages;
CREATE POLICY catalog_select_authenticated ON public.languages
  FOR SELECT TO authenticated USING (deleted_at IS NULL);

REVOKE ALL PRIVILEGES ON TABLE public.user_languages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_languages TO authenticated;
ALTER TABLE public.user_languages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_languages_select_own ON public.user_languages;
CREATE POLICY user_languages_select_own ON public.user_languages
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.fetch_user_languages(p_user_id UUID)
RETURNS TABLE (
  user_id UUID,
  language_id INTEGER,
  language_code TEXT,
  name TEXT,
  sort_order INTEGER,
  started_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $$
BEGIN
  PERFORM public.require_auth_user_id_match(p_user_id);
  RETURN QUERY
  SELECT p_user_id, language.language_id, language.language_code, language.name,
    language.sort_order, user_language.started_at,
    GREATEST(language.updated_at, COALESCE(user_language.updated_at, language.updated_at))
  FROM public.languages language
  LEFT JOIN public.user_languages user_language
    ON user_language.language_id = language.language_id AND user_language.user_id = p_user_id
  WHERE language.deleted_at IS NULL
  ORDER BY language.sort_order, language.language_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.fetch_user_languages(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fetch_user_languages(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.start_user_language(p_language_id INTEGER)
RETURNS TABLE (
  user_id UUID,
  language_id INTEGER,
  language_code TEXT,
  name TEXT,
  sort_order INTEGER,
  started_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $$
DECLARE v_user_id UUID;
BEGIN
  v_user_id := public.require_auth_user_id();
  INSERT INTO public.user_languages (user_id, language_id, started_at, updated_at)
  SELECT v_user_id, language.language_id, NOW(), NOW()
  FROM public.languages language
  WHERE language.language_id = p_language_id AND language.deleted_at IS NULL
  ON CONFLICT (user_id, language_id) DO NOTHING;

  IF NOT FOUND THEN
    PERFORM 1 FROM public.languages language
    WHERE language.language_id = p_language_id AND language.deleted_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Language does not exist'; END IF;
  END IF;

  RETURN QUERY
  SELECT v_user_id, language.language_id, language.language_code, language.name,
    language.sort_order, user_language.started_at, user_language.updated_at
  FROM public.languages language
  JOIN public.user_languages user_language
    ON user_language.language_id = language.language_id AND user_language.user_id = v_user_id
  WHERE language.language_id = p_language_id AND language.deleted_at IS NULL;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_user_language(INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_user_language(INTEGER) TO authenticated;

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

CREATE OR REPLACE FUNCTION public.upsert_user_items(
  p_user_items JSONB,
  p_language_id INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SET search_path TO public
AS $$
DECLARE
  v_auth_user_id UUID;
  v_entry JSONB;
  v_user_id UUID;
  v_item_id INT;
  v_progress_source_to_target INT;
  v_progress_target_to_source INT;
  v_started_at TIMESTAMPTZ;
  v_updated_at TIMESTAMPTZ;
  v_next_at_source_to_target TIMESTAMPTZ;
  v_next_at_target_to_source TIMESTAMPTZ;
  v_mastered_at_source_to_target TIMESTAMPTZ;
  v_mastered_at_target_to_source TIMESTAMPTZ;
  v_row_count INT := 0;
  -- constants to avoid duplicated literals
  v_empty_json CONSTANT JSONB := '[]'::JSONB;
  v_item_id_re CONSTANT TEXT := '^[0-9]+$';
  v_null_text CONSTANT TEXT := 'null';
  v_key_user_id CONSTANT TEXT := private.json_key_user_id();
  v_key_item_id CONSTANT TEXT := 'item_id';
  v_key_progress_source_to_target CONSTANT TEXT := 'progress_source_to_target';
  v_key_started_at CONSTANT TEXT := 'started_at';
  v_key_updated_at CONSTANT TEXT := private.json_key_updated_at();
  v_key_next_at_source_to_target CONSTANT TEXT := 'next_at_source_to_target';
  v_key_mastered_at_source_to_target CONSTANT TEXT := 'mastered_at_source_to_target';
  v_total_count INT := 0;
  v_upserted_count INT := 0;
  v_skipped_count INT := 0;
BEGIN
  IF p_user_items IS NULL OR p_user_items = v_empty_json THEN
    RETURN;
  END IF;

  v_auth_user_id := public.require_auth_user_id();

  -- Propagate unexpected row errors so the client does not advance its sync cursor past them.
  FOR v_entry IN SELECT * FROM jsonb_array_elements(p_user_items) LOOP
    v_total_count := v_total_count + 1;
    v_user_id := (v_entry->>v_key_user_id)::UUID;
    PERFORM public.assert_payload_user_id_matches_auth(v_user_id, v_auth_user_id);

    IF NOT (v_entry->>v_key_item_id) ~ v_item_id_re THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    v_item_id := (v_entry->>v_key_item_id)::INT;

    PERFORM 1
    FROM public.items i
    WHERE i.id = v_item_id;

    -- Skip entries for items that no longer exist (avoid FK errors).
    IF NOT FOUND THEN
      v_skipped_count := v_skipped_count + 1;
      CONTINUE;
    END IF;

    PERFORM 1
    FROM public.items i
    JOIN public.lessons lesson ON lesson.id = i.lesson_id
    WHERE i.id = v_item_id AND lesson.language_id = p_language_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'User item payload contains an item from another language';
    END IF;

    v_progress_source_to_target := GREATEST((v_entry->>v_key_progress_source_to_target)::INT, 0);
    v_progress_target_to_source := GREATEST((v_entry->>'progress_target_to_source')::INT, 0);
    v_started_at := NULLIF(v_entry->>v_key_started_at, v_null_text)::TIMESTAMPTZ;
    v_updated_at := (v_entry->>v_key_updated_at)::TIMESTAMPTZ;
    v_next_at_source_to_target := NULLIF(v_entry->>v_key_next_at_source_to_target, v_null_text)::TIMESTAMPTZ;
    v_next_at_target_to_source := NULLIF(v_entry->>'next_at_target_to_source', v_null_text)::TIMESTAMPTZ;
    v_mastered_at_source_to_target := NULLIF(v_entry->>v_key_mastered_at_source_to_target, v_null_text)::TIMESTAMPTZ;
    v_mastered_at_target_to_source := NULLIF(v_entry->>'mastered_at_target_to_source', v_null_text)::TIMESTAMPTZ;

    INSERT INTO public.user_items (
      user_id,
      item_id,
      progress_source_to_target,
      progress_target_to_source,
      started_at,
      updated_at,
      next_at_source_to_target,
      next_at_target_to_source,
      mastered_at_source_to_target,
      mastered_at_target_to_source
    )
    VALUES (
      v_user_id,
      v_item_id,
      v_progress_source_to_target,
      v_progress_target_to_source,
      v_started_at,
      v_updated_at,
      v_next_at_source_to_target,
      v_next_at_target_to_source,
      v_mastered_at_source_to_target,
      v_mastered_at_target_to_source
    )
    ON CONFLICT (user_id, item_id)
    DO UPDATE SET
      progress_source_to_target = EXCLUDED.progress_source_to_target,
      progress_target_to_source = EXCLUDED.progress_target_to_source,
      started_at = EXCLUDED.started_at,
      updated_at = EXCLUDED.updated_at,
      next_at_source_to_target = EXCLUDED.next_at_source_to_target,
      next_at_target_to_source = EXCLUDED.next_at_target_to_source,
      mastered_at_source_to_target = EXCLUDED.mastered_at_source_to_target,
      mastered_at_target_to_source = EXCLUDED.mastered_at_target_to_source
    WHERE EXCLUDED.updated_at > public.user_items.updated_at;

    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    v_upserted_count := v_upserted_count + COALESCE(v_row_count, 0);
  END LOOP;

  RAISE LOG 'user_items: incoming=% upserted=% skipped=%',
    v_total_count,
    v_upserted_count,
    v_skipped_count;

END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_user_items(JSONB, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_user_items(JSONB, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_fetch_user_items(
  p_user_id UUID,
  p_language_id INTEGER,
  p_last_synced_at TIMESTAMPTZ,
  p_user_items JSONB DEFAULT '[]'::JSONB,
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
DECLARE
  v_empty_json CONSTANT JSONB := '[]'::JSONB;
  v_key_user_id CONSTANT TEXT := private.json_key_user_id();
  v_user_id_mismatch_message CONSTANT TEXT := 'p_user_id does not match at least one user_id in p_user_items';
BEGIN
  PERFORM public.require_auth_user_id_match(p_user_id);

  IF p_user_items IS NOT NULL AND p_user_items <> v_empty_json THEN
    -- Validate every user_id in p_user_items matches p_user_id
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_user_items) AS entry
      WHERE (entry->>v_key_user_id)::UUID IS DISTINCT FROM p_user_id
    ) THEN
      RAISE EXCEPTION '%', v_user_id_mismatch_message;
    END IF;
    PERFORM public.upsert_user_items(p_user_items, p_language_id);
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.fetch_user_items(p_user_id, p_language_id, p_last_synced_at, p_sync_until);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_fetch_user_items(
  UUID, INTEGER, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_fetch_user_items(
  UUID, INTEGER, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) TO authenticated;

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

CREATE OR REPLACE FUNCTION public.upsert_user_lessons(
  p_user_lessons JSONB,
  p_language_id INTEGER
)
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

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_user_lessons) AS entry(lesson_id INTEGER)
    JOIN public.lessons lesson ON lesson.id = entry.lesson_id
    WHERE lesson.language_id <> p_language_id
  ) THEN
    RAISE EXCEPTION 'User lesson payload contains a lesson from another language';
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
  p_language_id INTEGER,
  p_last_synced_at TIMESTAMPTZ,
  p_user_lessons JSONB DEFAULT '[]'::JSONB,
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
  PERFORM public.upsert_user_lessons(p_user_lessons, p_language_id);

  RETURN QUERY
  SELECT *
  FROM public.fetch_user_lessons(p_user_id, p_language_id, p_last_synced_at, p_sync_until);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.upsert_user_lessons(JSONB, INTEGER) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.upsert_fetch_user_lessons(
  UUID, INTEGER, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_user_lessons(JSONB, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_fetch_user_lessons(
  UUID, INTEGER, TIMESTAMPTZ, JSONB, TIMESTAMPTZ
) TO authenticated;

COMMIT;
