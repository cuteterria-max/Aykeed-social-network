-- ============================================================
-- NEIGBOR community fixes — run in Supabase SQL Editor
-- Project: yjlnwspnalcztxvfvoke
-- Safe to re-run (idempotent). No tables or data are modified.
-- Fixes:
--   1) "infinite recursion detected in policy for relation community_members"
--   2) "duplicate key value violates unique constraint community_members_pkey" on join
--   3) lets appointed admins (moderators) edit/delete communities like the UI expects
-- ============================================================

-- ---------- 1. Helper functions (run these first) ----------

-- Is the signed-in user a member of the given community?
-- SECURITY DEFINER = runs as table owner, bypassing the policies on
-- community_members, which is what breaks the recursion loop.
create or replace function public.is_community_member(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.community_members cm
    where cm.community_id = p_community_id
      and cm.user_id = auth.uid()
  );
$$;

-- What is the signed-in user's role in the given community?
-- Returns 'owner' | 'admin' | 'member', or NULL if not a member.
create or replace function public.my_community_role(p_community_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.community_members
  where community_id = p_community_id
    and user_id = auth.uid();
$$;

-- Race-safe join for PUBLIC communities.
-- Returns 'joined' or 'already_member'. Never raises duplicate-key errors.
-- Private communities are rejected here; they keep the join-request flow.
create or replace function public.join_community(p_community_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_visibility text;
  v_existing text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  select visibility into v_visibility
  from public.communities
  where id = p_community_id;

  if not found then
    raise exception 'Community not found';
  end if;

  select role into v_existing
  from public.community_members
  where community_id = p_community_id
    and user_id = auth.uid();

  if v_existing is not null then
    return 'already_member';
  end if;

  if v_visibility <> 'public' then
    raise exception 'This community requires approval to join';
  end if;

  insert into public.community_members (community_id, user_id, role)
  values (p_community_id, auth.uid(), 'member')
  on conflict (community_id, user_id) do nothing;

  return 'joined';
end;
$$;

-- Lock the functions down: only signed-in users may call them.
revoke execute on function public.is_community_member(uuid) from public, anon;
revoke execute on function public.my_community_role(uuid) from public, anon;
revoke execute on function public.join_community(uuid) from public, anon;
grant execute on function public.is_community_member(uuid) to authenticated;
grant execute on function public.my_community_role(uuid) to authenticated;
grant execute on function public.join_community(uuid) to authenticated;

-- ---------- 2. Replace the recursive policies ----------

-- READ own memberships + memberships of communities I belong to
-- (previously queried community_members inside its own policy -> recursion)
drop policy if exists "community_members_select_authenticated" on public.community_members;
create policy "community_members_select_authenticated"
on public.community_members for select
to authenticated using (
  auth.uid() = user_id
  or public.is_community_member(community_members.community_id)
);

-- LEAVE own membership; owner/admin can remove a member
-- (previously also queried community_members inside its own policy -> recursion)
drop policy if exists "community_members_leave_self" on public.community_members;
create policy "community_members_leave_self"
on public.community_members for delete
to authenticated using (
  auth.uid() = user_id
  or public.my_community_role(community_members.community_id) in ('owner', 'admin')
);

-- EDIT community details: owner or admins (was owner-only, blocking moderators)
drop policy if exists "communities_update_owner" on public.communities;
create policy "communities_update_owner"
on public.communities for update
to authenticated
using (
  auth.uid() = owner_id
  or public.my_community_role(id) in ('owner', 'admin')
)
with check (
  auth.uid() = owner_id
  or public.my_community_role(id) in ('owner', 'admin')
);

-- DELETE community: owner or admins (was owner-only)
drop policy if exists "communities_delete_owner" on public.communities;
create policy "communities_delete_owner"
on public.communities for delete
to authenticated using (
  auth.uid() = owner_id
  or public.my_community_role(id) in ('owner', 'admin')
);

-- ---------- 3. Done. ----------
-- The policies on community_posts, community_post_comments and
-- community_join_requests query community_members, which is now safe:
-- the helpers above bypass RLS, so no recursion cascades from them.
-- Verify with:
--   select * from public.community_members limit 5;
-- If that returns rows (or an empty result with no error), the recursion is gone.
