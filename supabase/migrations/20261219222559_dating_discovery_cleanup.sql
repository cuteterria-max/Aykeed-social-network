/*
# Simplify dating_discovery gender preference logic

1. Changes
- Rewrites `dating_discovery` with a single clean CTE. Behavior:
  viewer's preferred_gender = 'everyone' accepts all genders; otherwise
  matches candidates whose gender equals the preference. Candidate must
  also be open to the viewer's gender (or open to everyone).
  Everything else (18+, active, not paused, not already swiped, not
  blocked either direction, age range) unchanged.

2. Security
- Same signature, same grants (authenticated only), still SECURITY DEFINER
  with fixed search_path. No policy changes.
*/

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
