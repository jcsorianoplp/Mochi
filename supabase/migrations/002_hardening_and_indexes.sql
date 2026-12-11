-- Mochi: Harden SECURITY DEFINER functions and add covering indexes for foreign keys.

-- 1. Revoke anon execution on public RPCs
REVOKE EXECUTE ON FUNCTION public.create_mochi_room(text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_mochi_room(text, text, text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_daily_prompt_state(date) FROM anon;
REVOKE EXECUTE ON FUNCTION public.submit_daily_prompt_answer(date, int, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_revealed_prompt_history(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.delete_stale_push_subscription(text) FROM anon;

-- 2. Move trigger functions into non-exposed private schema
CREATE OR REPLACE FUNCTION private.enforce_max_two_members()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  member_count int;
BEGIN
  SELECT count(*) INTO member_count
  FROM public.room_members
  WHERE room_id = NEW.room_id;

  IF member_count >= 2 THEN
    RAISE EXCEPTION 'This Mochi space already has two people.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_max_two_members() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_enforce_max_two_members ON public.room_members;
CREATE TRIGGER trg_enforce_max_two_members
  BEFORE INSERT ON public.room_members
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_max_two_members();

DROP FUNCTION IF EXISTS public.enforce_max_two_members();

CREATE OR REPLACE FUNCTION private.seed_default_status_presets()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.status_presets (room_id, user_id, emoji, label, sort_order)
  VALUES
    (NEW.room_id, NEW.user_id, '🏠', 'Heading home', 0),
    (NEW.room_id, NEW.user_id, '📚', 'In class', 1),
    (NEW.room_id, NEW.user_id, '🍜', 'Eating', 2),
    (NEW.room_id, NEW.user_id, '🫂', 'Need a hug', 3),
    (NEW.room_id, NEW.user_id, '💭', 'Miss you', 4),
    (NEW.room_id, NEW.user_id, '🎧', 'Focusing', 5),
    (NEW.room_id, NEW.user_id, '😴', 'Sleeping', 6),
    (NEW.room_id, NEW.user_id, '✨', 'Free to chat', 7);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.seed_default_status_presets() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_seed_default_status_presets ON public.room_members;
CREATE TRIGGER trg_seed_default_status_presets
  AFTER INSERT ON public.room_members
  FOR EACH ROW
  EXECUTE FUNCTION private.seed_default_status_presets();

DROP FUNCTION IF EXISTS public.seed_default_status_presets();

-- 3. Covering indexes for foreign keys
CREATE INDEX IF NOT EXISTS idx_canvas_state_updated_by ON public.canvas_state(updated_by);
CREATE INDEX IF NOT EXISTS idx_doodle_archive_saved_by ON public.doodle_archive(saved_by);
CREATE INDEX IF NOT EXISTS idx_pings_sender_id ON public.pings(sender_id);
CREATE INDEX IF NOT EXISTS idx_prompt_responses_prompt_id ON public.prompt_responses(prompt_id);
CREATE INDEX IF NOT EXISTS idx_prompt_responses_user_id ON public.prompt_responses(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
