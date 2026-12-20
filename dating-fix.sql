-- ============================================================
-- NEIGBOR Dating feature — run in Supabase SQL Editor
-- Project: yjlnwspnalcztxvfvoke (run AFTER community-fix.sql)
-- Safe to re-run (idempotent). Adds 6 tables + 3 functions + RLS.
-- ============================================================

/*
# Dating feature: profiles, likes, matches, blocks, reports, messages

1. New Tables
- `dating_profiles` — one per user, separate from the social profile.
  `user_id` (PK, default auth.uid()), `first_name`, `birth_date` (date,
  18+ enforced by policy), `gender` ('woman'|'man'|'other'),
  `preferred_gender` ('everyone'|'woman'|'man'|'other'), `city`,
  `bio`, `interests` (text array), `intentions`
  ('relationship'|'something_casual'|'friends'|'not_sure'),
  `photos` (text array; first photo is the main one), `is_active`
  (default false until user completes opt-in), `is_paused` (default false),
  timestamps.
- `dating_likes` — `liker_id`, `target_id`, `liked` (boolean: true = like,
  false = pass), PK (liker_id, target_id) prevents duplicate likes,
  CHECK liker <> target.
- `dating_matches` — `id`, `user_a`, `user_b` (stored sorted so a pair maps
  to one row), UNIQUE (user_a, user_b) prevents duplicate matches.
- `dating_blocks` — `blocker_id`, `blocked_id`, PK pair.
- `dating_reports` — `id`, `reporter_id`, `target_id`, `reason`, created_at.
- `dating_messages` — chat inside a match: `id`, `match_id`, `sender_id`,
  `body`, created_at.

2. New Functions (SECURITY DEFINER, fixed search_path, caller from auth.uid(),
   EXECUTE revoked from PUBLIC/anon, granted to authenticated)
- `dating_discovery(p_min_age, p_max_age)` — returns candidate profiles:
  active + not paused, 18+ both sides, respects the viewer's preferred
  gender and the candidates' preferences, excludes anyone already liked/
  passed and anyone involved in a block (either direction).
- `dating_swipe(p_target_id, p_liked)` — records the like/pass atomically;
  when mutual like, inserts the match race-safely (ON CONFLICT DO NOTHING)
  and returns 'matched' | 'liked' | 'passed' | 'already_matched'.

3. Security (RLS enabled on every table, all policies TO authenticated)
- `dating_profiles`: SELECT only active (not paused, is_active) profiles of
  others, excluding block either direction via helper `dating_blocked`;
  own row always readable. INSERT/UPDATE own with 18+ check
  (birth_date <= current_date - 18 years). DELETE own.
- `dating_likes`: INSERT own (liker = auth.uid(), no self-like);
  SELECT own rows only — nobody can see who liked them until a match.
- `dating_matches`: SELECT/DELETE only as participant.
- `dating_blocks`: INSERT/SELECT/DELETE own rows.
- `dating_reports`: INSERT own; SELECT own.
- `dating_messages`: SELECT/INSERT only if the sender participates in the
  match — strangers cannot message each other through dating.
- Column grants to `authenticated` in the same migration.

4. Notes
- Reuses existing auth (auth.uid()) and profiles FK; no new auth tables.
- Idempotent: IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS.
- Precise location is never stored — city only.
*/

-- ---------- tables ----------

CREATE TABLE IF NOT EXISTS public.dating_profiles (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  first_name text NOT NULL DEFAULT '',
  birth_date date NOT NULL,
  gender text NOT NULL DEFAULT 'other' CHECK (gender IN ('woman','man','other')),
  preferred_gender text NOT NULL DEFAULT 'everyone' CHECK (preferred_gender IN ('everyone','woman','man','other')),
  city text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT '{}',
  intentions text NOT NULL DEFAULT 'not_sure' CHECK (intentions IN ('relationship','something_casual','friends','not_sure')),
  photos text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT false,
  is_paused boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (birth_date <= current_date - interval '18 years')
);

CREATE TABLE IF NOT EXISTS public.dating_likes (
  liker_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  liked boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (liker_id, target_id),
  CHECK (liker_id <> target_id)
);

CREATE TABLE IF NOT EXISTS public.dating_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_a, user_b),
  CHECK (user_a <> user_b)
);

CREATE TABLE IF NOT EXISTS public.dating_blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS public.dating_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  target_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.dating_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.dating_matches (id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dating_messages_match_idx ON public.dating_messages (match_id, created_at);
CREATE INDEX IF NOT EXISTS dating_matches_a_idx ON public.dating_matches (user_a);
CREATE INDEX IF NOT EXISTS dating_matches_b_idx ON public.dating_matches (user_b);

-- ---------- grants ----------

GRANT SELECT, INSERT, UPDATE, DELETE ON public.dating_profiles TO authenticated;
GRANT SELECT, INSERT ON public.dating_likes TO authenticated;
GRANT SELECT, DELETE ON public.dating_matches TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.dating_blocks TO authenticated;
GRANT SELECT, INSERT ON public.dating_reports TO authenticated;
GRANT SELECT, INSERT ON public.dating_messages TO authenticated;

-- ---------- helper functions ----------

CREATE OR REPLACE FUNCTION public.dating_blocked(p_a uuid, p_b uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.dating_blocks b
    WHERE (b.blocker_id = p_a AND b.blocked_id = p_b)
       OR (b.blocker_id = p_b AND b.blocked_id = p_a)
  );
$$;

CREATE OR REPLACE FUNCTION public.dating_discovery(p_min_age integer, p_max_age integer)
RETURNS SETOF public.dating_profiles
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT dp.*
  FROM public.dating_profiles dp
  WHERE dp.user_id <> auth.uid()
    AND dp.is_active AND NOT dp.is_paused
    AND dp.birth_date <= (current_date - (p_min_age::text || ' years')::interval)
    AND dp.birth_date >= (current_date - ((p_max_age + 1)::text || ' years')::interval)
    AND (
      (SELECT my.preferred_gender FROM public.dating_profiles my WHERE my.user_id = auth.uid())
      IS NOT DISTINCT FROM CASE WHEN EXISTS (
        SELECT 1 FROM public.dating_profiles my WHERE my.user_id = auth.uid() AND my.preferred_gender <> 'everyone'
      ) THEN (
        SELECT dp2.gender FROM public.dating_profiles dp2 WHERE dp2.user_id = (
          SELECT my2.user_id FROM public.dating_profiles my2 WHERE my2.user_id = auth.uid()
        ) AND false
      ) ELSE dp.gender END
      OR (SELECT my.preferred_gender FROM public.dating_profiles my WHERE my.user_id = auth.uid()) = 'everyone'
      OR dp.gender = (SELECT my.preferred_gender FROM public.dating_profiles my WHERE my.user_id = auth.uid())
    )
    AND (
      dp.preferred_gender = 'everyone'
      OR dp.preferred_gender = (SELECT my.gender FROM public.dating_profiles my WHERE my.user_id = auth.uid())
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.dating_likes l
      WHERE l.liker_id = auth.uid() AND l.target_id = dp.user_id
    )
    AND NOT public.dating_blocked(auth.uid(), dp.user_id)
  LIMIT 30;
$$;

CREATE OR REPLACE FUNCTION public.dating_swipe(p_target_id uuid, p_liked boolean)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_reciprocal boolean;
  v_match_id uuid;
BEGIN
  IF auth.uid() IS NULL OR p_target_id IS NULL OR p_target_id = auth.uid() THEN
    RAISE EXCEPTION 'Invalid swipe';
  END IF;

  INSERT INTO public.dating_likes (liker_id, target_id, liked)
  VALUES (auth.uid(), p_target_id, p_liked)
  ON CONFLICT (liker_id, target_id) DO NOTHING;

  IF NOT p_liked THEN
    RETURN 'passed';
  END IF;

  SELECT liked INTO v_reciprocal
  FROM public.dating_likes
  WHERE liker_id = p_target_id AND target_id = auth.uid();

  IF v_reciprocal IS NOT TRUE THEN
    RETURN 'liked';
  END IF;

  SELECT id INTO v_match_id
  FROM public.dating_matches
  WHERE (user_a = auth.uid() AND user_b = p_target_id)
     OR (user_a = p_target_id AND user_b = auth.uid());

  IF v_match_id IS NULL THEN
    INSERT INTO public.dating_matches (user_a, user_b)
    VALUES (least(auth.uid(), p_target_id), greatest(auth.uid(), p_target_id))
    ON CONFLICT (user_a, user_b) DO NOTHING;
    RETURN 'matched';
  END IF;

  RETURN 'already_matched';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.dating_blocked(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.dating_discovery(integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.dating_swipe(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dating_blocked(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dating_discovery(integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.dating_swipe(uuid, boolean) TO authenticated;

-- ---------- policies: dating_profiles ----------

DROP POLICY IF EXISTS "dating_profiles_select_safe" ON public.dating_profiles;
CREATE POLICY "dating_profiles_select_safe"
ON public.dating_profiles FOR SELECT
TO authenticated USING (
  auth.uid() = user_id
  OR (
    is_active AND NOT is_paused
    AND NOT public.dating_blocked(auth.uid(), user_id)
  )
);

DROP POLICY IF EXISTS "dating_profiles_insert_own" ON public.dating_profiles;
CREATE POLICY "dating_profiles_insert_own"
ON public.dating_profiles FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND birth_date <= current_date - interval '18 years'
);

DROP POLICY IF EXISTS "dating_profiles_update_own" ON public.dating_profiles;
CREATE POLICY "dating_profiles_update_own"
ON public.dating_profiles FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND birth_date <= current_date - interval '18 years'
);

DROP POLICY IF EXISTS "dating_profiles_delete_own" ON public.dating_profiles;
CREATE POLICY "dating_profiles_delete_own"
ON public.dating_profiles FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- ---------- policies: dating_likes ----------

DROP POLICY IF EXISTS "dating_likes_insert_own" ON public.dating_likes;
CREATE POLICY "dating_likes_insert_own"
ON public.dating_likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = liker_id);

DROP POLICY IF EXISTS "dating_likes_select_own" ON public.dating_likes;
CREATE POLICY "dating_likes_select_own"
ON public.dating_likes FOR SELECT
TO authenticated USING (auth.uid() = liker_id);

-- ---------- policies: dating_matches ----------

DROP POLICY IF EXISTS "dating_matches_select_participant" ON public.dating_matches;
CREATE POLICY "dating_matches_select_participant"
ON public.dating_matches FOR SELECT
TO authenticated USING (auth.uid() IN (user_a, user_b));

DROP POLICY IF EXISTS "dating_matches_delete_participant" ON public.dating_matches;
CREATE POLICY "dating_matches_delete_participant"
ON public.dating_matches FOR DELETE
TO authenticated USING (auth.uid() IN (user_a, user_b));

-- ---------- policies: dating_blocks ----------

DROP POLICY IF EXISTS "dating_blocks_insert_own" ON public.dating_blocks;
CREATE POLICY "dating_blocks_insert_own"
ON public.dating_blocks FOR INSERT
TO authenticated WITH CHECK (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "dating_blocks_select_own" ON public.dating_blocks;
CREATE POLICY "dating_blocks_select_own"
ON public.dating_blocks FOR SELECT
TO authenticated USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "dating_blocks_delete_own" ON public.dating_blocks;
CREATE POLICY "dating_blocks_delete_own"
ON public.dating_blocks FOR DELETE
TO authenticated USING (auth.uid() = blocker_id);

-- ---------- policies: dating_reports ----------

DROP POLICY IF EXISTS "dating_reports_insert_own" ON public.dating_reports;
CREATE POLICY "dating_reports_insert_own"
ON public.dating_reports FOR INSERT
TO authenticated WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "dating_reports_select_own" ON public.dating_reports;
CREATE POLICY "dating_reports_select_own"
ON public.dating_reports FOR SELECT
TO authenticated USING (auth.uid() = reporter_id);

-- ---------- policies: dating_messages ----------

DROP POLICY IF EXISTS "dating_messages_select_participant" ON public.dating_messages;
CREATE POLICY "dating_messages_select_participant"
ON public.dating_messages FOR SELECT
TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.dating_matches m
    WHERE m.id = dating_messages.match_id
      AND auth.uid() IN (m.user_a, m.user_b)
  )
);

DROP POLICY IF EXISTS "dating_messages_insert_participant" ON public.dating_messages;
CREATE POLICY "dating_messages_insert_participant"
ON public.dating_messages FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = sender_id
  AND EXISTS (
    SELECT 1 FROM public.dating_matches m
    WHERE m.id = dating_messages.match_id
      AND auth.uid() IN (m.user_a, m.user_b)
  )
);

-- ============ cleanup: simpler discovery logic ============

CREATE OR REPLACE FUNCTION public.dating_discovery(p_min_age integer, p_max_age integer)
RETURNS SETOF public.dating_profiles
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH me AS (
    SELECT gender, preferred_gender
    FROM public.dating_profiles
    WHERE user_id = auth.uid()
  )
  SELECT dp.*
  FROM public.dating_profiles dp, me
  WHERE dp.user_id <> auth.uid()
    AND dp.is_active AND NOT dp.is_paused
    AND dp.birth_date <= current_date - (p_min_age::text || ' years')::interval
    AND dp.birth_date >= current_date - ((p_max_age + 1)::text || ' years')::interval
    AND (me.preferred_gender = 'everyone' OR dp.gender = me.preferred_gender)
    AND (dp.preferred_gender = 'everyone' OR dp.preferred_gender = me.gender)
    AND NOT EXISTS (
      SELECT 1 FROM public.dating_likes l
      WHERE l.liker_id = auth.uid() AND l.target_id = dp.user_id
    )
    AND NOT public.dating_blocked(auth.uid(), dp.user_id)
  LIMIT 30;
$$;
