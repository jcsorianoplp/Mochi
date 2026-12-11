-- Mochi: Private 2-Person Ping & Mini-Canvas PWA
-- Initial schema, strict RLS, RPCs, Realtime, and private Storage bucket.

-- 1. Private helper schema (non-exposed via Data API)
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

-- 2. Core tables
CREATE TABLE IF NOT EXISTS public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invite_code text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT 'Mochi',
  timezone text NOT NULL DEFAULT 'Asia/Manila',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.room_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  avatar_emoji text NOT NULL DEFAULT '🍡',
  accent_color text NOT NULL DEFAULT '#F4A5AE',
  status_emoji text NOT NULL DEFAULT '✨',
  status_label text NOT NULL DEFAULT 'Free to chat',
  status_updated_at timestamptz NOT NULL DEFAULT now(),
  last_pinged_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_room_members_room_id ON public.room_members(room_id);

CREATE TABLE IF NOT EXISTS public.status_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  emoji text NOT NULL,
  label text NOT NULL,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_status_presets_user_sort ON public.status_presets(user_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_status_presets_room_id ON public.status_presets(room_id);

CREATE TABLE IF NOT EXISTS public.canvas_state (
  room_id uuid PRIMARY KEY REFERENCES public.rooms(id) ON DELETE CASCADE,
  strokes jsonb NOT NULL DEFAULT '[]'::jsonb,
  stickers jsonb NOT NULL DEFAULT '[]'::jsonb,
  paper_color text NOT NULL DEFAULT '#FFFDF5',
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.doodle_archive (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  image_path text NOT NULL,
  caption text NOT NULL DEFAULT '',
  saved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doodle_archive_room_created ON public.doodle_archive(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.daily_prompts (
  id serial PRIMARY KEY,
  question text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('practical', 'playful', 'sweet', 'deep'))
);

CREATE TABLE IF NOT EXISTS public.prompt_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  prompt_date date NOT NULL,
  prompt_id int NOT NULL REFERENCES public.daily_prompts(id),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  answer text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (room_id, prompt_date, user_id)
);

CREATE INDEX IF NOT EXISTS idx_prompt_responses_room_date ON public.prompt_responses(room_id, prompt_date);

CREATE TABLE IF NOT EXISTS public.pings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('nudge', 'status', 'doodle', 'prompt')),
  message text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pings_room_created ON public.pings(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_room_user ON public.push_subscriptions(room_id, user_id);

-- 3. Private helper function for non-recursive RLS
CREATE OR REPLACE FUNCTION private.get_my_room_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT room_id
  FROM public.room_members
  WHERE user_id = (SELECT auth.uid())
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION private.get_my_room_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.get_my_room_id() TO authenticated;

-- 4. Triggers: 2-person cap & default status pills
CREATE OR REPLACE FUNCTION public.enforce_max_two_members()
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

DROP TRIGGER IF EXISTS trg_enforce_max_two_members ON public.room_members;
CREATE TRIGGER trg_enforce_max_two_members
  BEFORE INSERT ON public.room_members
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_two_members();

CREATE OR REPLACE FUNCTION public.seed_default_status_presets()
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

DROP TRIGGER IF EXISTS trg_seed_default_status_presets ON public.room_members;
CREATE TRIGGER trg_seed_default_status_presets
  AFTER INSERT ON public.room_members
  FOR EACH ROW
  EXECUTE FUNCTION public.seed_default_status_presets();

-- 5. Enable Row Level Security on every public table
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.status_presets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.canvas_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doodle_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prompt_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

-- rooms policies
DROP POLICY IF EXISTS "rooms_select_own" ON public.rooms;
CREATE POLICY "rooms_select_own" ON public.rooms
  FOR SELECT TO authenticated
  USING (id = private.get_my_room_id());

DROP POLICY IF EXISTS "rooms_update_own" ON public.rooms;
CREATE POLICY "rooms_update_own" ON public.rooms
  FOR UPDATE TO authenticated
  USING (id = private.get_my_room_id())
  WITH CHECK (id = private.get_my_room_id());

-- room_members policies
DROP POLICY IF EXISTS "room_members_select_room" ON public.room_members;
CREATE POLICY "room_members_select_room" ON public.room_members
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "room_members_update_self" ON public.room_members;
CREATE POLICY "room_members_update_self" ON public.room_members
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

-- status_presets policies
DROP POLICY IF EXISTS "status_presets_select_room" ON public.status_presets;
CREATE POLICY "status_presets_select_room" ON public.status_presets
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "status_presets_insert_self" ON public.status_presets;
CREATE POLICY "status_presets_insert_self" ON public.status_presets
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "status_presets_update_self" ON public.status_presets;
CREATE POLICY "status_presets_update_self" ON public.status_presets
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "status_presets_delete_self" ON public.status_presets;
CREATE POLICY "status_presets_delete_self" ON public.status_presets
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

-- canvas_state policies
DROP POLICY IF EXISTS "canvas_state_select_room" ON public.canvas_state;
CREATE POLICY "canvas_state_select_room" ON public.canvas_state
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "canvas_state_update_room" ON public.canvas_state;
CREATE POLICY "canvas_state_update_room" ON public.canvas_state
  FOR UPDATE TO authenticated
  USING (room_id = private.get_my_room_id())
  WITH CHECK (room_id = private.get_my_room_id());

-- doodle_archive policies
DROP POLICY IF EXISTS "doodle_archive_select_room" ON public.doodle_archive;
CREATE POLICY "doodle_archive_select_room" ON public.doodle_archive
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "doodle_archive_insert_room" ON public.doodle_archive;
CREATE POLICY "doodle_archive_insert_room" ON public.doodle_archive
  FOR INSERT TO authenticated
  WITH CHECK (room_id = private.get_my_room_id() AND saved_by = (SELECT auth.uid()));

DROP POLICY IF EXISTS "doodle_archive_delete_room" ON public.doodle_archive;
CREATE POLICY "doodle_archive_delete_room" ON public.doodle_archive
  FOR DELETE TO authenticated
  USING (room_id = private.get_my_room_id());

-- daily_prompts policies
DROP POLICY IF EXISTS "daily_prompts_select_all" ON public.daily_prompts;
CREATE POLICY "daily_prompts_select_all" ON public.daily_prompts
  FOR SELECT TO anon, authenticated
  USING (true);

-- prompt_responses policies (CRITICAL: only read OWN rows directly so partner answer never leaks before reveal)
DROP POLICY IF EXISTS "prompt_responses_select_self" ON public.prompt_responses;
CREATE POLICY "prompt_responses_select_self" ON public.prompt_responses
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "prompt_responses_insert_self" ON public.prompt_responses;
CREATE POLICY "prompt_responses_insert_self" ON public.prompt_responses
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "prompt_responses_update_self" ON public.prompt_responses;
CREATE POLICY "prompt_responses_update_self" ON public.prompt_responses
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

-- pings policies
DROP POLICY IF EXISTS "pings_select_room" ON public.pings;
CREATE POLICY "pings_select_room" ON public.pings
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "pings_insert_self" ON public.pings;
CREATE POLICY "pings_insert_self" ON public.pings
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

-- push_subscriptions policies
DROP POLICY IF EXISTS "push_subscriptions_select_room" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_select_room" ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "push_subscriptions_insert_self" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_insert_self" ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "push_subscriptions_update_self" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_update_self" ON public.push_subscriptions
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id())
  WITH CHECK (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

DROP POLICY IF EXISTS "push_subscriptions_delete_self" ON public.push_subscriptions;
CREATE POLICY "push_subscriptions_delete_self" ON public.push_subscriptions
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND room_id = private.get_my_room_id());

-- 6. RPC Functions
CREATE OR REPLACE FUNCTION public.create_mochi_room(
  p_display_name text,
  p_avatar_emoji text DEFAULT '🍡',
  p_accent_color text DEFAULT '#F4A5AE',
  p_timezone text DEFAULT 'Asia/Manila'
)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_existing_room uuid;
  v_invite_code text;
  v_room public.rooms;
  v_clean_name text := trim(coalesce(p_display_name, ''));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'Display name is required';
  END IF;

  SELECT room_id INTO v_existing_room FROM public.room_members WHERE user_id = v_user_id;
  IF v_existing_room IS NOT NULL THEN
    RAISE EXCEPTION 'You are already in a Mochi space';
  END IF;

  LOOP
    v_invite_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE invite_code = v_invite_code);
  END LOOP;

  INSERT INTO public.rooms (invite_code, name, timezone)
  VALUES (v_invite_code, 'Our Mochi', coalesce(nullif(trim(p_timezone), ''), 'Asia/Manila'))
  RETURNING * INTO v_room;

  INSERT INTO public.room_members (user_id, room_id, display_name, avatar_emoji, accent_color)
  VALUES (
    v_user_id,
    v_room.id,
    left(v_clean_name, 32),
    coalesce(nullif(trim(p_avatar_emoji), ''), '🍡'),
    coalesce(nullif(trim(p_accent_color), ''), '#F4A5AE')
  );

  INSERT INTO public.canvas_state (room_id, updated_by)
  VALUES (v_room.id, v_user_id);

  RETURN v_room;
END;
$$;

REVOKE ALL ON FUNCTION public.create_mochi_room(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_mochi_room(text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.join_mochi_room(
  p_invite_code text,
  p_display_name text,
  p_avatar_emoji text DEFAULT '🍓',
  p_accent_color text DEFAULT '#A7D7C5'
)
RETURNS public.rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_existing_room uuid;
  v_room public.rooms;
  v_member_count int;
  v_clean_code text := upper(trim(coalesce(p_invite_code, '')));
  v_clean_name text := trim(coalesce(p_display_name, ''));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF length(v_clean_name) = 0 THEN
    RAISE EXCEPTION 'Display name is required';
  END IF;

  IF length(v_clean_code) < 4 THEN
    RAISE EXCEPTION 'Enter a valid invite code';
  END IF;

  SELECT room_id INTO v_existing_room FROM public.room_members WHERE user_id = v_user_id;
  IF v_existing_room IS NOT NULL THEN
    RAISE EXCEPTION 'You are already in a Mochi space';
  END IF;

  SELECT * INTO v_room FROM public.rooms WHERE invite_code = v_clean_code;
  IF v_room.id IS NULL THEN
    RAISE EXCEPTION 'Invite code not found. Double-check the 6 characters.';
  END IF;

  SELECT count(*) INTO v_member_count FROM public.room_members WHERE room_id = v_room.id;
  IF v_member_count >= 2 THEN
    RAISE EXCEPTION 'This Mochi space already has two people.';
  END IF;

  INSERT INTO public.room_members (user_id, room_id, display_name, avatar_emoji, accent_color)
  VALUES (
    v_user_id,
    v_room.id,
    left(v_clean_name, 32),
    coalesce(nullif(trim(p_avatar_emoji), ''), '🍓'),
    coalesce(nullif(trim(p_accent_color), ''), '#A7D7C5')
  );

  RETURN v_room;
END;
$$;

REVOKE ALL ON FUNCTION public.join_mochi_room(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_mochi_room(text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_daily_prompt_state(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_room_id uuid;
  v_total int;
  v_offset int;
  v_prompt public.daily_prompts;
  v_my_resp public.prompt_responses;
  v_partner_resp public.prompt_responses;
  v_revealed boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_room_id := private.get_my_room_id();
  IF v_room_id IS NULL THEN
    RAISE EXCEPTION 'No Mochi space found for user';
  END IF;

  SELECT count(*) INTO v_total FROM public.daily_prompts;
  IF v_total = 0 THEN
    RETURN jsonb_build_object('error', 'No prompts configured');
  END IF;

  v_offset := abs(hashtext(v_room_id::text || ':' || p_date::text)) % v_total;
  SELECT * INTO v_prompt FROM public.daily_prompts ORDER BY id ASC OFFSET v_offset LIMIT 1;

  SELECT * INTO v_my_resp
  FROM public.prompt_responses
  WHERE room_id = v_room_id AND prompt_date = p_date AND user_id = v_user_id
  LIMIT 1;

  SELECT * INTO v_partner_resp
  FROM public.prompt_responses
  WHERE room_id = v_room_id AND prompt_date = p_date AND user_id <> v_user_id
  LIMIT 1;

  v_revealed := (v_my_resp.id IS NOT NULL AND v_partner_resp.id IS NOT NULL);

  RETURN jsonb_build_object(
    'prompt_id', v_prompt.id,
    'question', v_prompt.question,
    'category', v_prompt.category,
    'prompt_date', p_date::text,
    'my_answer', v_my_resp.answer,
    'my_answered_at', v_my_resp.created_at,
    'partner_answered', (v_partner_resp.id IS NOT NULL),
    'partner_answer', CASE WHEN v_revealed THEN v_partner_resp.answer ELSE NULL END,
    'partner_answered_at', CASE WHEN v_revealed THEN v_partner_resp.created_at ELSE NULL END,
    'revealed', v_revealed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_daily_prompt_state(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_daily_prompt_state(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_daily_prompt_answer(
  p_date date,
  p_prompt_id int,
  p_answer text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_room_id uuid;
  v_clean_answer text := trim(coalesce(p_answer, ''));
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_room_id := private.get_my_room_id();
  IF v_room_id IS NULL THEN
    RAISE EXCEPTION 'No Mochi space found for user';
  END IF;

  IF length(v_clean_answer) = 0 THEN
    RAISE EXCEPTION 'Answer cannot be empty';
  END IF;

  INSERT INTO public.prompt_responses (room_id, prompt_date, prompt_id, user_id, answer)
  VALUES (v_room_id, p_date, p_prompt_id, v_user_id, left(v_clean_answer, 400))
  ON CONFLICT (room_id, prompt_date, user_id)
  DO UPDATE SET answer = EXCLUDED.answer, created_at = now();

  RETURN public.get_daily_prompt_state(p_date);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_daily_prompt_answer(date, int, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_daily_prompt_answer(date, int, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_revealed_prompt_history(p_limit int DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_room_id uuid;
  v_result jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_room_id := private.get_my_room_id();
  IF v_room_id IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT coalesce(jsonb_agg(entry ORDER BY prompt_date DESC), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT
      pr.prompt_date::text AS prompt_date,
      dp.question,
      dp.category,
      jsonb_agg(
        jsonb_build_object(
          'user_id', pr.user_id,
          'display_name', coalesce(rm.display_name, 'Mochi'),
          'avatar_emoji', coalesce(rm.avatar_emoji, '🍡'),
          'answer', pr.answer,
          'created_at', pr.created_at
        )
        ORDER BY (pr.user_id = v_user_id) DESC
      ) AS responses
    FROM public.prompt_responses pr
    JOIN public.daily_prompts dp ON dp.id = pr.prompt_id
    LEFT JOIN public.room_members rm ON rm.user_id = pr.user_id AND rm.room_id = pr.room_id
    WHERE pr.room_id = v_room_id
    GROUP BY pr.prompt_date, dp.question, dp.category
    HAVING count(*) >= 2
    ORDER BY pr.prompt_date DESC
    LIMIT greatest(1, least(coalesce(p_limit, 30), 100))
  ) entry;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_revealed_prompt_history(int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_revealed_prompt_history(int) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_stale_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := (SELECT auth.uid());
  v_room_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_room_id := private.get_my_room_id();
  IF v_room_id IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM public.push_subscriptions
  WHERE endpoint = p_endpoint AND room_id = v_room_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_stale_push_subscription(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_stale_push_subscription(text) TO authenticated;

-- 7. Seed 64 curated Daily Prompts
INSERT INTO public.daily_prompts (question, category) VALUES
  ('What are you craving to eat this week?', 'practical'),
  ('What is a small win from today?', 'playful'),
  ('What song has been stuck in your head lately?', 'playful'),
  ('What is one errand or chore I could take off your plate?', 'practical'),
  ('What moment today made you smile even a little?', 'sweet'),
  ('If we teleported somewhere for dinner tonight, where?', 'playful'),
  ('How is your social battery right now, 1 to 10?', 'practical'),
  ('What is something tiny I do that always makes you feel loved?', 'sweet'),
  ('What movie or show should we queue up next?', 'practical'),
  ('What would your ideal lazy Sunday morning look like?', 'playful'),
  ('What is on your mind that you have not said out loud yet?', 'deep'),
  ('Coffee, tea, or sweet treat—what do you need right now?', 'practical'),
  ('What is a memory of us that pops into your head randomly?', 'sweet'),
  ('What is one thing you are looking forward to this weekend?', 'practical'),
  ('If you could pause time for an hour today, how would you spend it?', 'playful'),
  ('What made you laugh hardest this week?', 'playful'),
  ('Is there anything stressing you out that we can talk through later?', 'deep'),
  ('What scent or sound instantly calms you down?', 'deep'),
  ('What snack should we definitely keep stocked at all times?', 'practical'),
  ('What was the best part of your morning?', 'sweet'),
  ('Pick a spontaneous mini-date we could do in under two hours.', 'playful'),
  ('What is one thing you appreciate about yourself today?', 'deep'),
  ('How did you sleep last night, honestly?', 'practical'),
  ('What photo of us is your favorite right now?', 'sweet'),
  ('If today had a weather forecast for your mood, what is it?', 'playful'),
  ('What is a tiny habit you want to try together?', 'practical'),
  ('What compliment are you secretly hoping to hear today?', 'sweet'),
  ('What is one place in our city we still have not explored?', 'playful'),
  ('What drained your energy most today?', 'deep'),
  ('What is your comfort meal when everything feels chaotic?', 'practical'),
  ('If we had a matching pair of something silly, what would it be?', 'playful'),
  ('When did you last feel super proud of yourself?', 'deep'),
  ('What is one thing we should cook or bake together soon?', 'practical'),
  ('What song reminds you of me right now?', 'sweet'),
  ('Are you needing advice, distraction, or just a hug tonight?', 'practical'),
  ('What was your weirdest thought today?', 'playful'),
  ('What is one dream or goal you have been quietly thinking about?', 'deep'),
  ('What time did you feel happiest today?', 'sweet'),
  ('Pick our next weekend treat: ice cream, pastries, or street food?', 'practical'),
  ('What emoji best sums up your day so far?', 'playful'),
  ('What is something new you learned recently?', 'playful'),
  ('What would make tomorrow 10% easier for you?', 'practical'),
  ('Which inside joke of ours never gets old?', 'sweet'),
  ('What are you grateful for right this second?', 'deep'),
  ('If we took a day trip with zero plans, morning person or night owl mode?', 'playful'),
  ('What is one thing you are excited to tell me later?', 'sweet'),
  ('What background noise helps you focus best?', 'practical'),
  ('What did younger you think life right now would look like?', 'deep'),
  ('If you drew our current mood as an animal, which animal?', 'playful'),
  ('What do you want more of in our routine together?', 'deep'),
  ('What little gift under $5 would brighten your week?', 'practical'),
  ('What was the kindest thing someone did for you lately?', 'sweet'),
  ('What game or activity should we play next time we hang out?', 'playful'),
  ('What is one boundary or rest block you need this week?', 'practical'),
  ('When do you feel most like yourself around me?', 'deep'),
  ('What dessert could you eat every single day without getting tired?', 'playful'),
  ('What is one thing you want to remember about this season of life?', 'deep'),
  ('Do you want a quiet cozy night or a busy adventure next?', 'practical'),
  ('What is a tiny detail about me you noticed early on?', 'sweet'),
  ('What chore do you weirdly not mind doing?', 'playful'),
  ('What is your go-to late-night craving?', 'practical'),
  ('How can I cheer you on this week?', 'sweet'),
  ('What is one thing you want to finish before Friday?', 'practical'),
  ('What makes you feel instantly safe and relaxed?', 'deep')
ON CONFLICT (question) DO NOTHING;

-- 8. Realtime setup
ALTER TABLE public.room_members REPLICA IDENTITY FULL;
ALTER TABLE public.canvas_state REPLICA IDENTITY FULL;
ALTER TABLE public.pings REPLICA IDENTITY FULL;
ALTER TABLE public.prompt_responses REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'room_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'canvas_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.canvas_state;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'pings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pings;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'doodle_archive'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.doodle_archive;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'prompt_responses'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.prompt_responses;
  END IF;
END;
$$;

-- 9. Private Storage Bucket (mochi-media) + RLS scoped to room_id folder
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'mochi-media',
  'mochi-media',
  false,
  5242880,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "mochi_media_select" ON storage.objects;
CREATE POLICY "mochi_media_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'mochi-media'
    AND (storage.foldername(name))[1] = private.get_my_room_id()::text
  );

DROP POLICY IF EXISTS "mochi_media_insert" ON storage.objects;
CREATE POLICY "mochi_media_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'mochi-media'
    AND (storage.foldername(name))[1] = private.get_my_room_id()::text
  );

DROP POLICY IF EXISTS "mochi_media_update" ON storage.objects;
CREATE POLICY "mochi_media_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'mochi-media'
    AND (storage.foldername(name))[1] = private.get_my_room_id()::text
  )
  WITH CHECK (
    bucket_id = 'mochi-media'
    AND (storage.foldername(name))[1] = private.get_my_room_id()::text
  );

DROP POLICY IF EXISTS "mochi_media_delete" ON storage.objects;
CREATE POLICY "mochi_media_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'mochi-media'
    AND (storage.foldername(name))[1] = private.get_my_room_id()::text
  );
