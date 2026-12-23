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
