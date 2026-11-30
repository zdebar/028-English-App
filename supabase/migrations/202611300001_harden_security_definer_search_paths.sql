-- Pin exposed SECURITY DEFINER functions to an empty search path.
-- Their referenced relations and functions are schema-qualified in the bodies.
ALTER FUNCTION public.handle_new_auth_user()
  SET search_path = '';

ALTER FUNCTION public.hard_delete_user()
  SET search_path = '';
