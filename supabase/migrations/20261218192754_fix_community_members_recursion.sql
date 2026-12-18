/*
# Fix infinite recursion in community_members RLS policies

1. Problem
- The SELECT policy on `community_members` checked membership by querying
  `community_members` itself, and the DELETE policy did the same. Postgres
  evaluates policies recursively, so every read of the table blew up with
  "infinite recursion detected in policy for relation community_members"
  (SQLSTATE 42P17). This broke the communities screens and surfaced as a
  500 error on `GET /rest/v1/community_members`.

2. Solution
- Add `is_community_member(p_community_id uuid)`, a SECURITY DEFINER
  function that runs as the table owner and therefore bypasses RLS on
  `community_members`. It answers "is the current logged-in user a member
  of this community?" without re-triggering the table's own policies.
  Hardened per platform rules: fixed `search_path`, caller identity taken
  from `auth.uid()` (never a parameter), executable only by `authenticated`.
- Rewrite the SELECT policy to use the helper: members see all rows of
  communities they belong to (needed for member lists); everyone still
  sees their own row.
- Rewrite the DELETE policy to use the helper for the "is this remover an
  owner/admin" check. The helper now takes the community id directly, so
  the recursion disappears. Users can still leave their own membership.

3. Tables modified
- `community_members`: two policies replaced, no columns or rows changed.
- New function `is_community_member(uuid)`.

4. Security
- RLS stays enabled; policies stay scoped `TO authenticated`.
- `is_community_member` is SECURITY DEFINER with `SET search_path = public`,
  `REVOKE`d from `anon` and `PUBLIC`, `GRANT`ed to `authenticated` only.
  It reads but never writes, so it cannot be abused to escalate roles.

5. Notes
- Idempotent: `CREATE OR REPLACE FUNCTION` and `DROP POLICY IF EXISTS`.
- No data is touched; existing memberships, roles and communities are
  preserved exactly.
*/

CREATE OR REPLACE FUNCTION public.is_community_member(p_community_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.community_members cm
    WHERE cm.community_id = p_community_id
      AND cm.user_id = auth.uid()
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_community_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_community_member(uuid) TO authenticated;

DROP POLICY IF EXISTS "community_members_select_authenticated" ON public.community_members;
CREATE POLICY "community_members_select_authenticated"
ON public.community_members FOR SELECT
TO authenticated USING (
  auth.uid() = user_id
  OR public.is_community_member(community_members.community_id)
);

DROP POLICY IF EXISTS "community_members_leave_self" ON public.community_members;
CREATE POLICY "community_members_leave_self"
ON public.community_members FOR DELETE
TO authenticated USING (
  auth.uid() = user_id
  OR public.is_community_member(community_members.community_id)
    AND EXISTS (
      SELECT 1 FROM public.community_members me
      WHERE me.community_id = community_members.community_id
        AND me.user_id = auth.uid()
        AND me.role IN ('owner', 'admin')
    )
);
