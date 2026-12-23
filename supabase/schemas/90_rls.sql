SET search_path TO public;

CREATE OR REPLACE FUNCTION public.is_non_demo_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path TO public
AS $$
  SELECT COALESCE(((auth.jwt() -> 'app_metadata'::TEXT) ->> 'is_demo'::TEXT)::BOOLEAN, FALSE) = FALSE;
$$;

REVOKE EXECUTE ON FUNCTION public.is_non_demo_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_non_demo_user() TO authenticated;

-- Catalog tables are shared content. Anonymous app users still read these
-- through Supabase Auth, so the direct table grants target authenticated only.
REVOKE ALL PRIVILEGES ON TABLE
  public.items,
  public.lessons,
  public.languages,
  public.levels,
  public.notes,
  public.groups,
  public.group_items,
  public.group_relations
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.items,
  public.lessons,
  public.languages,
  public.levels,
  public.notes,
  public.groups,
  public.group_items,
  public.group_relations
TO authenticated;

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.languages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_relations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS catalog_select_authenticated ON public.groups;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.group_items;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.group_relations;
CREATE POLICY catalog_select_authenticated ON public.groups FOR SELECT TO authenticated USING (true);
CREATE POLICY catalog_select_authenticated ON public.group_items FOR SELECT TO authenticated USING (true);
CREATE POLICY catalog_select_authenticated ON public.group_relations FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Enable read access for all users" ON public.items;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.lessons;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.levels;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.notes;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.items;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.lessons;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.languages;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.levels;
DROP POLICY IF EXISTS catalog_select_authenticated ON public.notes;
CREATE POLICY catalog_select_authenticated ON public.items
  FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY catalog_select_authenticated ON public.lessons
  FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY catalog_select_authenticated ON public.languages
  FOR SELECT TO authenticated
  USING (deleted_at IS NULL);

REVOKE ALL PRIVILEGES ON TABLE public.user_languages FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.user_languages TO authenticated;
ALTER TABLE public.user_languages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_languages_select_own ON public.user_languages;
CREATE POLICY user_languages_select_own ON public.user_languages
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY catalog_select_authenticated ON public.levels
  FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY catalog_select_authenticated ON public.notes
  FOR SELECT TO authenticated
  USING (TRUE);

REVOKE ALL PRIVILEGES ON TABLE public.users FROM PUBLIC, anon, authenticated;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Enable users to view their own data only" ON public.users;
DROP POLICY IF EXISTS users_select_own ON public.users;
DROP POLICY IF EXISTS users_update_own_settings ON public.users;

REVOKE ALL PRIVILEGES ON TABLE public.user_lessons FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.user_lessons TO authenticated;
ALTER TABLE public.user_lessons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_lessons_select_own ON public.user_lessons;
DROP POLICY IF EXISTS user_lessons_insert_own ON public.user_lessons;
DROP POLICY IF EXISTS user_lessons_update_own_non_demo ON public.user_lessons;
CREATE POLICY user_lessons_select_own ON public.user_lessons
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));
CREATE POLICY user_lessons_insert_own ON public.user_lessons
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_non_demo_user());
CREATE POLICY user_lessons_update_own_non_demo ON public.user_lessons
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_non_demo_user())
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_non_demo_user());

REVOKE ALL PRIVILEGES ON TABLE
  public.user_items
FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.user_items
TO authenticated;

ALTER TABLE public.user_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow regular users to modify their own data" ON public.user_items;
DROP POLICY IF EXISTS user_items_delete_own_non_demo ON public.user_items;
DROP POLICY IF EXISTS user_items_insert_own_non_demo ON public.user_items;
DROP POLICY IF EXISTS user_items_select_own ON public.user_items;
DROP POLICY IF EXISTS user_items_update_own_non_demo ON public.user_items;

CREATE POLICY user_items_select_own ON public.user_items
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY user_items_insert_own_non_demo ON public.user_items
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_non_demo_user()
  );
CREATE POLICY user_items_update_own_non_demo ON public.user_items
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_non_demo_user()
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_non_demo_user()
  );
CREATE POLICY user_items_delete_own_non_demo ON public.user_items
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_non_demo_user()
  );
