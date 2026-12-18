# Project memory

## Product intent & audience

- **NEIGBOR** (rebranded from AYKEED): social network (Vite + React, originally Figma Make design) on Supabase — feeds, stories, posts, communities, real-time messaging, notifications, profiles, search, settings.
- Worldwide audience; genuine LOCAL (city-filtered) vs WORLDWIDE (unfiltered) feeds.
- X-style post detail page with threaded replies, reached by clicking feed posts (no page reload, back returns to feed).

## Brand personality & voice

- Figma-derived design language (blue scheme, dark backgrounds) retained through the rebrand; no other tone signals yet.

## Visual design & UX direction

- Preserve original design; no redesigns beyond requested; never hide/remove buttons to fix layout.
- Fully responsive; user tests on laptop and phone — always validate mobile rendering explicitly.
- Modals: bottom sheets on mobile with fixed height = tracked visible viewport, internally scrolling forms, capped textareas (~25vh); desktop modal layout separate (`ActionModal` in `src/components/shared.tsx`, styles in `src/index.css`).
- Post detail: X-inspired layout — original post separated from replies, icon action bar, reply rows clickable to commenter profile, oldest-first replies.
- Community UI: Groups/Pages tabs, hero cover + profile image cards, Feed/Members/About tabs. Permission-aware buttons: Join for visitors, Leave for members, Edit/Delete only for owner/admins.
- Settings headings navigate to separate pages (proposed, not yet implemented).

## Decisions, constraints & rationale

- Supabase backend (auth, PostgreSQL, Storage, Realtime, RLS): profiles, posts, comments, likes, stories (24h expiry), follows, blocks, reports, communities (with roles), conversations/messages, notifications, private `media` bucket, location RPCs. Auth: email/password + Google OAuth, email verification, protected routes. Service-role keys never in frontend.
- Codebase map: `src/lib/auth.tsx`, `src/lib/data.ts` (`formatTime`, `timeAgo`), `src/lib/posts.ts`, `src/lib/icons.tsx`, `src/App.tsx` (routing, unread hook), `src/screens/` (incl. `post-detail.tsx`), `src/components/shared.tsx`.
- Hard user constraints: no mock data, no disconnecting Supabase, no breaking auth, no deleting tables/records (preserve "gamers" community), no unrelated changes, no duplicates, reuse schema/FKs, respect RLS. Fix by editing existing screens; user explicitly demands DB-level fixes over superficial frontend changes.
- **CRITICAL: MCP database tools are connected to a DIFFERENT Supabase project than the app.** App talks to project `yjlnwspnalcztxvfvoke` (has real data); tools' project has fix migrations applied but zero rows. All prior "applied" migrations landed on the empty lookalike — this explains recurring persistence of the recursion error and the "function not found" join errors. Cannot redirect tools from workspace; user must run SQL manually.
- Delivered `community-fix.sql` at project root for the user to run in Supabase SQL Editor on the real project (`yjlnwspnalcztxvfvoke`): security-definer helper functions (fixed `search_path`) for membership/role checks to kill infinite recursion; rewritten read + member-removal policies using helpers; edit/delete policies for owner **or** admins; race-safe `join_community` RPC (checks existing membership, public vs approval flow, no duplicate-key errors). Idempotent, non-destructive, RLS stays enabled.
- Post detail done: navigation-passed post ID, like with live count, comment jump-to-replies, share copies link, comment composer blocks empty/duplicates, comments saved to existing `comments` table with profile join.
- Inspect existing DB before changes; reuse tables; migrations only where needed. Stale diagnostics may reference an old `../lib/posts` missing-import error — already fixed; verify before re-fixing.

## Open questions & assumptions

- **Community fix unverified**: user must run `community-fix.sql` on the real project; not complete until recursion is gone and join/post/comment/edit/delete are tested with separate visitor, member, and admin accounts (user explicitly requires this).
- **Workspace re-provisioning is recurring** (`.env` vanished twice); `.env` restoration needs user approval; Supabase project reference ID beyond `yjlnwspnalcztxvfvoke` unknown. Redundant empty Supabase project may need deletion (only after real project confirmed working).
- End-to-end testing pending: registration flows, Local/Worldwide filtering, terms gating, stories expiry, messaging, uploads. Post detail unconfirmed in UI.
- Mobile modal round-2 fix and mobile rendering of post detail unconfirmed on user's phone.
- Favicon logo file still needed from user; Google OAuth "Could not connect to server" is a Supabase dashboard/provider config issue on the user's side.
- Whether recreated `.figma/make/site.json` matches original settings is unconfirmed.
- Remaining roadmap: `.env` restoration, rotation draft persistence (sessionStorage plan), settings accordion → sub-pages, date/time display choice, username-availability "permission denied" fix (likely missing grant, may block sign-ups), local-feed radius tuning, member commenting in communities (offered, pending user request).