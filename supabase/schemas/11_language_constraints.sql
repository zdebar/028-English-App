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
