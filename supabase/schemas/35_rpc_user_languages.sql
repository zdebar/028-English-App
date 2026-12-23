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
