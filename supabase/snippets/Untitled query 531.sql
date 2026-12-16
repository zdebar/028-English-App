BEGIN;

-- Všechny aktivní lekce označí jako dokončené.
WITH lesson_rows AS MATERIALIZED (
  SELECT
    u.id AS user_id,
    l.id AS lesson_id,
    transaction_timestamp() AS started_at
  FROM public.users AS u
  CROSS JOIN public.lessons AS l
  WHERE l.deleted_at IS NULL
)
INSERT INTO public.user_lessons (
  user_id,
  lesson_id,
  started_at,
  completed_at,
  updated_at
)
SELECT
  user_id,
  lesson_id,
  started_at,
  started_at,
  started_at
FROM lesson_rows
ON CONFLICT (user_id, lesson_id) DO UPDATE SET
  started_at = EXCLUDED.started_at,
  completed_at = EXCLUDED.completed_at,
  updated_at = EXCLUDED.updated_at;

-- Aktivní položky nastaví jako po běžném úspěšném prvním procvičení.
WITH scheduled_items AS MATERIALIZED (
  SELECT
    u.id AS user_id,
    i.id AS item_id,
    transaction_timestamp() AS started_at,
    transaction_timestamp()
      + round(600 * (0.8 + random() * 0.4))::integer * interval '1 second' AS next_at
  FROM public.users AS u
  CROSS JOIN public.items AS i
  JOIN public.lessons AS l ON l.id = i.lesson_id
  WHERE i.deleted_at IS NULL
    AND l.deleted_at IS NULL
)
INSERT INTO public.user_items (
  user_id,
  item_id,
  progress_cz_to_en,
  progress_en_to_cz,
  started_at,
  updated_at,
  next_at_cz_to_en,
  next_at_en_to_cz,
  mastered_at_cz_to_en,
  mastered_at_en_to_cz
)
SELECT
  user_id,
  item_id,
  1,
  1,
  started_at,
  started_at,
  next_at,
  next_at,
  NULL,
  NULL
FROM scheduled_items
ON CONFLICT (user_id, item_id) DO UPDATE SET
  progress_cz_to_en = EXCLUDED.progress_cz_to_en,
  progress_en_to_cz = EXCLUDED.progress_en_to_cz,
  started_at = EXCLUDED.started_at,
  updated_at = EXCLUDED.updated_at,
  next_at_cz_to_en = EXCLUDED.next_at_cz_to_en,
  next_at_en_to_cz = EXCLUDED.next_at_en_to_cz,
  mastered_at_cz_to_en = EXCLUDED.mastered_at_cz_to_en,
  mastered_at_en_to_cz = EXCLUDED.mastered_at_en_to_cz;

COMMIT;