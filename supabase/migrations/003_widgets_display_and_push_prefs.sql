-- Mochi: Customizable widget preferences, shared mini-note widget state,
-- notification preferences, and revocable Home-Screen Widget tokens.

-- 1. Per-user widget layout, display density, and notification preferences
ALTER TABLE public.room_members
  ADD COLUMN IF NOT EXISTS widget_preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS notification_prefs jsonb NOT NULL DEFAULT '{"nudge":true,"status":true,"doodle":true,"prompt":true,"note":true}'::jsonb;

ALTER TABLE public.room_members
  DROP CONSTRAINT IF EXISTS room_members_widget_prefs_size_check;
ALTER TABLE public.room_members
  ADD CONSTRAINT room_members_widget_prefs_size_check
  CHECK (pg_column_size(widget_preferences) <= 16384);

ALTER TABLE public.room_members
  DROP CONSTRAINT IF EXISTS room_members_notification_prefs_size_check;
ALTER TABLE public.room_members
  ADD CONSTRAINT room_members_notification_prefs_size_check
  CHECK (pg_column_size(notification_prefs) <= 4096);

-- 2. Shared room widgets (e.g., Pinned Mini-Note) + Realtime sync
ALTER TABLE public.rooms
  ADD COLUMN IF NOT EXISTS shared_widgets jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.rooms
  DROP CONSTRAINT IF EXISTS rooms_shared_widgets_size_check;
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_shared_widgets_size_check
  CHECK (pg_column_size(shared_widgets) <= 16384);

ALTER TABLE public.rooms REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'rooms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
  END IF;
END;
$$;

-- 3. Allow 'note' ping kind for Pinned Mini-Note updates
ALTER TABLE public.pings
  DROP CONSTRAINT IF EXISTS pings_kind_check;
ALTER TABLE public.pings
  ADD CONSTRAINT pings_kind_check
  CHECK (kind IN ('nudge', 'status', 'doodle', 'prompt', 'note'));

-- 4. Revocable per-user tokens for Phone Home-Screen Widget Bridge
CREATE TABLE IF NOT EXISTS public.widget_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  label text NOT NULL DEFAULT 'Home Screen Widget',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  CONSTRAINT widget_tokens_config_size_check CHECK (pg_column_size(config) <= 4096)
);

CREATE INDEX IF NOT EXISTS idx_widget_tokens_user_id ON public.widget_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_widget_tokens_room_id ON public.widget_tokens(room_id);

ALTER TABLE public.widget_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "widget_tokens_select_self" ON public.widget_tokens;
CREATE POLICY "widget_tokens_select_self" ON public.widget_tokens
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "widget_tokens_insert_self" ON public.widget_tokens;
CREATE POLICY "widget_tokens_insert_self" ON public.widget_tokens
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "widget_tokens_update_self" ON public.widget_tokens;
CREATE POLICY "widget_tokens_update_self" ON public.widget_tokens
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "widget_tokens_delete_self" ON public.widget_tokens;
CREATE POLICY "widget_tokens_delete_self" ON public.widget_tokens
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());