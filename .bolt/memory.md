# Project memory

## Product intent & audience

- **NEIGBOR** (rebranded from AYKEED): social network (Vite + React, originally Figma Make design) on Supabase — feeds, stories, posts, communities, real-time messaging, notifications, profiles, search, settings.
- Worldwide audience; genuine LOCAL (city-filtered) vs WORLDWIDE (unfiltered) feeds.
- New: X (Twitter)-style post detail page with threaded replies, reached by clicking feed posts (no page reload, back returns to feed).

## Brand personality & voice

- Existing Figma-derived design language (blue scheme, dark backgrounds) retained through the rebrand; no other tone signals yet.

## Visual design & UX direction

- Preserve original design: blue palette, dark backgrounds, cards, typography, layouts. No redesigns beyond requested; never hide/remove buttons to fix layout.
- Fully responsive; user tests on laptop and phone — always validate mobile rendering explicitly.
- Modals: bottom sheets on mobile with fixed height = tracked visible viewport, internally scrolling forms, capped textareas (~25vh); desktop modal layout separate (`ActionModal` in `src/components/shared.tsx`, styles in `src/index.css`).
- Post detail: X-inspired layout — original post visually separated from replies, icon action bar (like/comment/share, no plain-text buttons), reply rows clickable to open commenter profile, oldest-first reply ordering (X convention). Responsive to phone widths.
- Settings headings navigate to separate pages (proposed, not yet implemented).
- New community UI: Groups/Pages tabs, hero cover + profile image cards, Feed/Members/About tabs in community detail.

## Decisions, constraints & rationale

- Supabase backend (auth, PostgreSQL, Storage, Realtime, RLS): profiles, posts, comments, likes, stories (24h expiry), follows, blocks, reports, communities (with roles), conversations/messages, notifications, private `media` bucket, location RPCs. Auth: email/password + Google OAuth, email verification, protected routes.
- RLS on all tables; service-role keys never in frontend.
- Codebase map: `src/lib/auth.tsx` (session), `src/lib/data.ts` (`formatTime`, `timeAgo`), `src/lib/posts.ts` (post queries; created for post detail), `src/lib/icons.tsx` (icon set; bookmark/hidden-eye/clock added), `src/App.tsx` (routing, unread hook), `src/screens/` (incl. `post-detail.tsx`), `src/components/shared.tsx` (screen registry/navigation types).
- Hard user constraints: no mock data replacing real DB functionality, no disconnecting Supabase, no breaking auth, no deleting tables/records (preserve "gamers" community), no unrelated changes, no duplicate screens/tables, reuse existing schema and FK relationships, respect RLS.
- **Post detail done**: dedicated page fed correct post ID from home feed via navigation (no reload); like with live count, comment jump-to-replies, share copies link; comment composer blocks empty/duplicate submissions, auto-refreshes list, loading/empty/error states; comments saved to existing `comments` table with commenter profile join.
- **DB fix applied**: community membership RLS policies queried their own table → infinite recursion breaking all communities requests. Fixed via security-definer helper function answering membership checks; policies rewritten to use it. No data touched. Note: migration exists on live DB but couldn't be mirrored in local migration history (missing `.env` at the time).
- Stale diagnostics can reference an old `../lib/posts` missing-import error — that import is fixed; verify before re-fixing.
- Inspect existing DB before changes; reuse tables; migrations only where needed; authorization-scoped policies.

## Open questions & assumptions

- **Workspace re-provisioning is recurring** (`.env` vanished twice) — likely to recur; `.env` restoration still needs user approval; Supabase project reference ID still unknown.
- **End-to-end testing pending**: post detail click-through, like/comment/share, comment submission on live data, registration flows, Local/Worldwide filtering, community admin actions, terms gating, stories expiry, messaging, uploads. User has not yet confirmed post detail works in UI.
- Mobile modal round-2 fix and mobile rendering of post detail unconfirmed on user's phone.
- Favicon logo file still needed from user; Google OAuth "Could not connect to server" is a Supabase dashboard/provider config issue on the user's side.
- Whether recreated `.figma/make/site.json` matches original settings is unconfirmed.
- Remaining roadmap: `.env` restoration, rotation draft persistence (sessionStorage plan), settings accordion → sub-pages, date/time display choice (chat timestamps vs fake status bar — awaiting user), username-availability "permission denied" fix (likely missing grant, may block sign-ups), local-feed radius tuning.