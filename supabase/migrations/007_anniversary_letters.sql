-- Mochi: Anniversary Letters keepsake collection, 4-photo Polaroids,
-- gift unwrapping, and optional "Open Together" (wait for partner) unlock trigger.

CREATE TABLE IF NOT EXISTS public.anniversary_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 80),
  occasion_label text NOT NULL DEFAULT 'Anniversary' CHECK (length(occasion_label) <= 40),
  body text NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 6000),
  photos jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(photos) = 'array' AND jsonb_array_length(photos) <= 4),
  gift_theme text NOT NULL DEFAULT 'strawberry' CHECK (gift_theme IN ('strawberry', 'matcha', 'butter', 'lavender')),
  delivery_mode text NOT NULL DEFAULT 'instant' CHECK (delivery_mode IN ('instant', 'wait_together')),
  sent_at timestamptz NOT NULL DEFAULT now(),
  unlocked_at timestamptz,
  opened_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_anniversary_letters_room_sent
  ON public.anniversary_letters (room_id, sent_at DESC);

CREATE INDEX IF NOT EXISTS idx_anniversary_letters_sender_id
  ON public.anniversary_letters (sender_id);

-- Trigger to handle instant unlock & "Open Together" mutual unlock
CREATE OR REPLACE FUNCTION private.handle_anniversary_letter_unlock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_partner_waiting_count int;
BEGIN
  SELECT count(*) INTO v_partner_waiting_count
  FROM public.anniversary_letters
  WHERE room_id = NEW.room_id
    AND sender_id <> NEW.sender_id
    AND delivery_mode = 'wait_together'
    AND unlocked_at IS NULL;

  IF v_partner_waiting_count > 0 THEN
    -- Unlock waiting partner letter(s) and unlock the newly inserted letter too
    UPDATE public.anniversary_letters
    SET unlocked_at = now()
    WHERE room_id = NEW.room_id
      AND sender_id <> NEW.sender_id
      AND delivery_mode = 'wait_together'
      AND unlocked_at IS NULL;

    IF NEW.unlocked_at IS NULL THEN
      UPDATE public.anniversary_letters
      SET unlocked_at = now()
      WHERE id = NEW.id;
    END IF;
  ELSIF NEW.delivery_mode = 'instant' AND NEW.unlocked_at IS NULL THEN
    UPDATE public.anniversary_letters
    SET unlocked_at = now()
    WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_anniversary_letter_unlock() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_anniversary_letter_unlock ON public.anniversary_letters;
CREATE TRIGGER trg_anniversary_letter_unlock
  AFTER INSERT ON public.anniversary_letters
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_anniversary_letter_unlock();

-- Enable strict Row Level Security
ALTER TABLE public.anniversary_letters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anniversary_letters_select_room" ON public.anniversary_letters;
CREATE POLICY "anniversary_letters_select_room" ON public.anniversary_letters
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "anniversary_letters_insert_self" ON public.anniversary_letters;
CREATE POLICY "anniversary_letters_insert_self" ON public.anniversary_letters
  FOR INSERT TO authenticated
  WITH CHECK (
    room_id = private.get_my_room_id()
    AND sender_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "anniversary_letters_update_room" ON public.anniversary_letters;
CREATE POLICY "anniversary_letters_update_room" ON public.anniversary_letters
  FOR UPDATE TO authenticated
  USING (room_id = private.get_my_room_id())
  WITH CHECK (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "anniversary_letters_delete_sender" ON public.anniversary_letters;
CREATE POLICY "anniversary_letters_delete_sender" ON public.anniversary_letters
  FOR DELETE TO authenticated
  USING (
    room_id = private.get_my_room_id()
    AND sender_id = (SELECT auth.uid())
  );

-- Enable Realtime on anniversary_letters
ALTER TABLE public.anniversary_letters REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'anniversary_letters'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.anniversary_letters;
  END IF;
END;
$$;

-- Allow 'letter' ping kind
ALTER TABLE public.pings
  DROP CONSTRAINT IF EXISTS pings_kind_check;
ALTER TABLE public.pings
  ADD CONSTRAINT pings_kind_check
  CHECK (kind IN ('nudge', 'status', 'doodle', 'prompt', 'note', 'task', 'letter'));

-- Include 'letter' in default notification_prefs
ALTER TABLE public.room_members
  ALTER COLUMN notification_prefs
  SET DEFAULT '{"nudge":true,"status":true,"doodle":true,"prompt":true,"note":true,"task":true,"letter":true}'::jsonb;
