# Project memory

## Product intent & audience

- **NEIGBOR** (rebranded from AYKEED): social network (Vite + React, originally Figma Make design) on Supabase — feeds, stories, posts, communities, real-time messaging, notifications, profiles, search, settings.
- Worldwide audience; genuine LOCAL (city-filtered) vs WORLDWIDE (unfiltered) feeds.
- X-style post detail page with threaded replies, reached by clicking feed posts (no page reload, back returns to feed).

## Brand personality & voice

- Existing Figma-derived design language (blue scheme, dark backgrounds) retained through the rebrand; no other tone signals yet.

## Visual design & UX direction

- Preserve original design: blue palette, dark backgrounds, cards, typography, layouts. No redesigns beyond requested; never hide/remove buttons to fix layout.
- Fully responsive; user tests on laptop and phone — always validate mobile rendering explicitly.
- Modals: bottom sheets on mobile with fixed height = tracked visible viewport, internally scrolling forms, capped textareas (~25vh); desktop modal layout separate (`ActionModal` in `src/components/shared.tsx`, styles in `src/index.css`).
- Post detail: X-inspired layout — original post separated from replies, icon action bar, reply rows clickable to commenter profile, oldest-first replies. Responsive to phone widths.
- Settings headings navigate to separate pages (proposed, not yet implemented).
- Community UI: Groups/Pages tabs, hero cover + profile image cards, Feed/Members/About tabs. Permission-aware buttons: Join for visitors, Leave for members, Edit/Delete only for owners/admins, with immediate UI update after join/leave.

## Decisions, constraints & rationale

- Supabase backend (auth, PostgreSQL, Storage, Realtime, RLS): profiles, posts, comments, likes, stories (24h expiry), follows, blocks, reports, communities (with roles), conversations/messages, notifications, private `media` bucket, location RPCs. Auth: email/password + Google OAuth, email verification, protected routes.
- RLS on all tables; service-role keys never in frontend.
- Codebase map: `src/lib/auth.tsx`, `src/lib/data.ts` (`formatTime`, `timeAgo`), `src/lib/posts.ts`, `src/lib/icons.tsx`, `src/App.tsx` (routing, unread hook), `src/screens/` (incl. `post-detail.tsx`), `src/components/shared.tsx`.
- Hard user constraints: no mock data, no disconnecting Supabase, no breaking auth, no deleting tables/records (preserve "gamers" community), no unrelated changes, no duplicates, reuse schema/FKs, respect RLS. Fix by editing existing screens — no redesigns.
- **Community permission/recursion fixes applied (live DB)**:
  - RLS infinite recursion on `community_members`: read-side policy fixed earlier via security-definer helper (fixed `search_path`); this round fixed the remaining recursive DELETE (member-removal) policy to use the helper. Update/delete policies now accept owner **or** owner/admin — previously moderators' saves were rejected by DB despite visible buttons.
  - Posts/comments/join-request policies checked against live DB; none self-reference.
  - Join flow: new DB function (RPC) checks existing membership, verifies public community (private keeps approval flow), inserts race-safely — duplicate-key errors can no longer occur; friendly "already a member" message and button flips to Leave.
  - Frontend: join via RPC, role re-synced from DB on page load (covers ownership when member row not visible), graceful error handling. Community screens changed + one migration; user does not need to run SQL.
  - Member commenting inside community posts intentionally deferred (comment box doesn't exist — new feature, not a fix).
- Post detail done: navigation-passed post ID, like with live count, comment jump-to-replies, share copies link, comment composer blocks empty/duplicates, comments saved to existing `comments` table with profile join.
- Inspect existing DB before changes; reuse tables; migrations only where needed; authorization-scoped policies. Stale diagnostics may reference an old `../lib/posts` missing-import error — already fixed; verify before re-fixing.

## Open questions & assumptions

- **Workspace re-provisioning is recurring** (`.env` vanished twice) — likely to recur; `.env` restoration still needs user approval; Supabase project reference ID unknown.
- **End-to-end testing pending**: community join/leave with different roles (user asked to test; awaiting confirmation), moderator edit, registration flows, Local/Worldwide filtering, terms gating, stories expiry, messaging, uploads. Post detail still unconfirmed in UI by user.
- Mobile modal round-2 fix and mobile rendering of post detail unconfirmed on user's phone.
- Favicon logo file still needed from user; Google OAuth "Could not connect to server" is a Supabase dashboard/provider config issue on the user's side.
- Whether recreated `.figma/make/site.json` matches original settings is unconfirmed.
- Remaining roadmap: `.env` restoration, rotation draft persistence (sessionStorage plan), settings accordion → sub-pages, date/time display choice (awaiting user), username-availability "permission denied" fix (likely missing grant, may block sign-ups), local-feed radius tuning, member commenting in communities (offered, pending user request).