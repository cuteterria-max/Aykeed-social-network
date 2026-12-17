# Project memory

## Product intent & audience

- **NEIGBOR** (rebranded from AYKEED, request 1 done): social network (Vite + React, originally Figma Make design) on Supabase — feeds, stories, posts, communities, real-time messaging, notifications, profiles, search, settings.
- Worldwide audience; genuine LOCAL (city-filtered) vs WORLDWIDE (unfiltered) feeds.

## Brand personality & voice

- Existing Figma-derived design language (blue scheme, dark backgrounds) retained through the rebrand; no other tone signals yet.

## Visual design & UX direction

- Preserve original design: blue palette, dark backgrounds, cards, typography, layouts. No redesigns beyond requested; never hide/remove buttons to fix layout.
- Fully responsive; user tests on laptop and phone — always validate mobile rendering explicitly.
- Modals: bottom sheets on mobile with fixed height = tracked visible viewport, internally scrolling forms, capped textareas (~25vh) so action buttons stay above keyboards; desktop modal layout separate and untouched (`ActionModal` in `src/components/shared.tsx`, styles in `src/index.css`).
- Settings headings navigate to separate pages (proposed, not yet implemented).
- New community UI: Groups/Pages tabs, hero cover + profile image cards, search, Feed/Members/About tabs in community detail.

## Decisions, constraints & rationale

- Supabase backend (auth, PostgreSQL, Storage, Realtime, RLS): profiles, posts, comments, likes, stories (24h expiry), follows, blocks, reports, communities (with roles), conversations/messages, notifications, private `media` bucket, location RPCs. Auth: email/password + Google OAuth, email verification, auto-created profile, protected routes.
- Location: browser geolocation with permission, reverse geocoding; GPS stored privately, distance via server-side RPC; opt-out supported.
- RLS on all tables; service-role keys never in frontend. Prior security-audit migration fixed community role tautologies, notification forgery, over-broad `anon` grants, missing conversations insert policy.
- Codebase map: `src/lib/auth.tsx` (session), `src/lib/data.ts` (`formatTime`, `timeAgo`, feed queries), `src/App.tsx` (routing, unread hook, fake "9:41" status bar), `src/screens/`, `src/components/shared.tsx` (`ActionModal`), modal styles in `src/index.css`.
- Hard user constraints: no mock data replacing real DB functionality, no disconnecting Supabase, no breaking auth, no deleting tables/records (must preserve existing "gamers" community and data), no unnecessary unrelated changes. Figma Make export needs `.figma/make/site.json` at root.
- **Read-only DB inspection done** (per explicit user request: no modify/disconnect/migrate/create): connection confirmed to Supabase managed PostgreSQL (v17.12, db `postgres`), all 8 project migrations present and matching disk; security advisories/reporting enabled. Supabase project reference ID could NOT be retrieved — connection file (`.env`) missing again after workspace re-provision (all files re-timestamped, build output cleared); previous file had valid URL + key. Preview will crash ("supabaseUrl is required") until `.env` restored; user informed, restoration offered but not yet approved.
- **Rebrand done**: title/metadata/favicon via site config file; "N" logo + NEIGBOR wordmark across header, auth screens, loading, settings, legal fine print; no AYKEED remaining. Favicon image still default until user supplies logo file.
- **Feeds split done**: Local = public-account posts from viewer's city with location sharing on; Worldwide = public posts everywhere, no location filter; genuinely different queries, pagination preserved.
- **Post location privacy done**: `share_location` on posts; create screen toggle; off = no location stored at all; on = city/country chip under author/timestamp. Independent of profile visibility.
- **Communities redesign done** (two migrations): profile picture, cover, category, city, public/private; join requests with admin approval function; moderator role powers; private community content hidden via RLS from non-members; edit, member removal, moderator appointment, delete with confirmation. Pages tab is an honest "coming soon" (groups are the unified engine).
- **Terms acceptance done**: checkbox gates Create Account button; in-app Terms/Privacy pages; acceptance stored in new table with timestamp + version; revalidated server-side before signup; Google sign-up requires the box first.
- Inspect existing DB before changes; reuse tables; migrations only where needed; preserve records; authorization-scoped policies.

## Open questions & assumptions

- **Workspace re-provisioning is recurring** (`.env` vanished before, again now) — likely to recur; regeneration may be needed each time.
- Supabase project reference ID still unknown (blocked on missing `.env`).
- **End-to-end testing pending** for: registration flows, Local/Worldwide filtering with accounts in different cities, community admin actions, terms gating, stories expiry, messaging, uploads.
- User hasn't confirmed mobile modal round-2 fix on their phone.
- Favicon logo file still needed from user; Google OAuth "Could not connect to server" is a Supabase dashboard/provider config issue on the user's side.
- Whether recreated `.figma/make/site.json` matches original settings is unconfirmed.
- Remaining roadmap: `.env` restoration approval, rotation draft persistence (sessionStorage plan), settings accordion → sub-pages, date/time display choice (chat timestamps vs fake status bar — awaiting user), username-availability "permission denied" fix (likely missing grant, may block sign-ups), local-feed radius tuning.