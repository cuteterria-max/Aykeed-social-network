/*
# Community permissions: finish recursion fix, race-safe joining, admin authority

1. Problem
- The DELETE policy on `community_members` still queried `community_members`
  itself (the admin branch of "can this remover act?"), so deleting a member
  could still raise "infinite recursion detected in policy" (42P17).
- Joining a public community inserted straight into `community_members`.
  Double-clicks or stale screens raised
  "duplicate key value violates unique constraint community_members_pkey"
  (23505) to the user.
- Edit/delete authority in the database was owner-only, while the interface
  already shows these controls to appointed admins (moderators), so admin
  edits failed at the database even though the UI allowed them.

2. New functions (both SECURITY DEFINER, fixed search_path, caller identity
   taken from auth.uid(), executable by `authenticated` only)
- `is_community_member(uuid)` — already existed; unchanged.
- `my_community_role(p_community_id uuid) RETURNS text` — returns the
  caller's role ('owner' | 'admin' | 'member') or NULL if not a member.
  Replaces self-referencing subqueries inside policies.
- `join_community(p_community_id uuid) RETURNS text` — atomic, race-safe
  public-community join. Checks the caller is signed in, that the community
  exists and is public (private communities keep the approval flow), that
  the caller is not already a member, then inserts with ON CONFLICT
  DO NOTHING so simultaneous join attempts cannot raise a duplicate-key
  error. Returns 'already_member' or 'joined'.

3. Policies rewritten (all scoped TO authenticated; RLS stays enabled)
- `community_members_leave_self` (DELETE): admin branch now uses
  `my_community_role(...)` instead of querying `community_members` again —
  removes the last self-reference (recursion fix).
- `communities_update_owner` (UPDATE): owner OR admins (owner/admin of that
  community) may edit community details.
- `communities_delete_owner` (DELETE): owner OR admins may delete.
- Regular members and visitors still cannot edit or delete: the helper
  returns 'member' or NULL for them, failing both policies.

4. Grants
- EXECUTE on both new functions to `authenticated`; revoked from PUBLIC/anon.
- No table grants changed: existing INSERT/UPDATE/DELETE grants on
  communities/community_members already cover the flows above.

5. Notes
- No tables created or dropped, no data touched. Idempotent via
  CREATE OR REPLACE / DROP POLICY IF EXISTS.
- Private-community approval flow (join requests + approve RPC) unchanged.
*/

CREATE OR REPLACE FUNCTION public.my_community_role(p_community_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.community_members
  WHERE community_id = p_community_id
    AND user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.join_community(p_community_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_visibility text;
  v_existing text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT visibility INTO v_visibility
  FROM public.communities
  WHERE id = p_community_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Community not found';
  END IF;

  SELECT role INTO v_existing
  FROM public.community_members
  WHERE community_id = p_community_id
    AND user_id = auth.uid();

  IF v_existing IS NOT NULL THEN
    RETURN 'already_member';
  END IF;

  IF v_visibility <> 'public' THEN
    RAISE EXCEPTION 'This community requires approval to join';
  END IF;

  INSERT INTO public.community_members (community_id, user_id, role)
  VALUES (p_community_id, auth.uid(), 'member')
  ON CONFLICT (community_id, user_id) DO NOTHING;

  RETURN 'joined';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.my_community_role(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_community_role(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.join_community(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_community(uuid) TO authenticated;

DROP POLICY IF EXISTS "community_members_leave_self" ON public.community_members;
CREATE POLICY "community_members_leave_self"
ON public.community_members FOR DELETE
TO authenticated USING (
  auth.uid() = user_id
  OR public.my_community_role(community_members.community_id) IN ('owner', 'admin')
);

DROP POLICY IF EXISTS "communities_update_owner" ON public.communities;
CREATE POLICY "communities_update_owner"
ON public.communities FOR UPDATE
TO authenticated
USING (
  auth.uid() = owner_id
  OR public.my_community_role(id) IN ('owner', 'admin')
)
WITH CHECK (
  auth.uid() = owner_id
  OR public.my_community_role(id) IN ('owner', 'admin')
);

DROP POLICY IF EXISTS "communities_delete_owner" ON public.communities;
CREATE POLICY "communities_delete_owner"
ON public.communities FOR DELETE
TO authenticated USING (
  auth.uid() = owner_id
  OR public.my_community_role(id) IN ('owner', 'admin')
);
