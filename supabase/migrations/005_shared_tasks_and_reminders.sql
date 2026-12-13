-- Mochi: Shared Task Tracker with due dates, phone reminders, and Realtime sync.

CREATE TABLE IF NOT EXISTS public.shared_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_to text NOT NULL DEFAULT 'both' CHECK (assigned_to IN ('both', 'creator', 'partner')),
  title text NOT NULL CHECK (length(trim(title)) > 0 AND length(title) <= 120),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 400),
  due_at timestamptz,
  reminder_enabled boolean NOT NULL DEFAULT true,
  reminder_offset_minutes int NOT NULL DEFAULT 30 CHECK (reminder_offset_minutes >= 0 AND reminder_offset_minutes <= 10080),
  remind_at timestamptz,
  reminder_sent_at timestamptz,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shared_tasks_room_due
  ON public.shared_tasks (room_id, completed, due_at ASC NULLS LAST);

CREATE INDEX IF NOT EXISTS idx_shared_tasks_created_by
  ON public.shared_tasks (created_by);

CREATE INDEX IF NOT EXISTS idx_shared_tasks_pending_reminders
  ON public.shared_tasks (remind_at)
  WHERE completed = false
    AND reminder_enabled = true
    AND reminder_sent_at IS NULL
    AND remind_at IS NOT NULL;

ALTER TABLE public.shared_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shared_tasks_select_room" ON public.shared_tasks;
CREATE POLICY "shared_tasks_select_room" ON public.shared_tasks
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "shared_tasks_insert_room" ON public.shared_tasks;
CREATE POLICY "shared_tasks_insert_room" ON public.shared_tasks
  FOR INSERT TO authenticated
  WITH CHECK (
    room_id = private.get_my_room_id()
    AND (created_by IS NULL OR created_by = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "shared_tasks_update_room" ON public.shared_tasks;
CREATE POLICY "shared_tasks_update_room" ON public.shared_tasks
  FOR UPDATE TO authenticated
  USING (room_id = private.get_my_room_id())
  WITH CHECK (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "shared_tasks_delete_room" ON public.shared_tasks;
CREATE POLICY "shared_tasks_delete_room" ON public.shared_tasks
  FOR DELETE TO authenticated
  USING (room_id = private.get_my_room_id());

ALTER TABLE public.shared_tasks REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'shared_tasks'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_tasks;
  END IF;
END;
$$;

-- Expand pings kind CHECK to include 'task'
ALTER TABLE public.pings
  DROP CONSTRAINT IF EXISTS pings_kind_check;
ALTER TABLE public.pings
  ADD CONSTRAINT pings_kind_check
  CHECK (kind IN ('nudge', 'status', 'doodle', 'prompt', 'note', 'task'));

-- Update notification_prefs default to include task alerts
ALTER TABLE public.room_members
  ALTER COLUMN notification_prefs
  SET DEFAULT '{"nudge":true,"status":true,"doodle":true,"prompt":true,"note":true,"task":true}'::jsonb;