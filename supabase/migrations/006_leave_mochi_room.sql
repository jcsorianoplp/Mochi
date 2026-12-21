-- Mochi: Allow a member to leave their current pair/room so they can join or create a new one.

CREATE OR REPLACE FUNCTION public.leave_mochi_room()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_room_id uuid;
  v_remaining int;
  v_room_deleted boolean := false;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT room_id INTO v_room_id
  FROM public.room_members
  WHERE user_id = v_user_id
  LIMIT 1;

  IF v_room_id IS NULL THEN
    RETURN jsonb_build_object('left', false, 'room_deleted', false);
  END IF;

  DELETE FROM public.status_presets
  WHERE user_id = v_user_id AND room_id = v_room_id;

  DELETE FROM public.push_subscriptions
  WHERE user_id = v_user_id AND room_id = v_room_id;

  DELETE FROM public.widget_tokens
  WHERE user_id = v_user_id AND room_id = v_room_id;

  DELETE FROM public.room_members
  WHERE user_id = v_user_id AND room_id = v_room_id;

  SELECT count(*) INTO v_remaining
  FROM public.room_members
  WHERE room_id = v_room_id;

  IF v_remaining = 0 THEN
    DELETE FROM public.rooms WHERE id = v_room_id;
    v_room_deleted := true;
  END IF;

  RETURN jsonb_build_object('left', true, 'room_deleted', v_room_deleted);
END;
$$;

REVOKE ALL ON FUNCTION public.leave_mochi_room() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.leave_mochi_room() TO authenticated;
