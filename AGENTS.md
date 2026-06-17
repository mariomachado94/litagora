# Litagora Agent Instructions

Read this file first in a fresh session.

## Entry Order

1. Read [`docs/project-overview.md`](docs/project-overview.md).
2. Use [`README.md`](README.md) for setup and run commands.
3. Treat `supabase/schema.sql` as the database source of truth.

## Project State

Litagora is a mobile-first MVP for finding someone to talk to about the book they are currently active on.

The current implemented loop is:

```txt
Auth
-> Profile setup
-> Active book selection
-> Discover
-> Profile detail
-> Send request
-> Requests
-> Accept
-> Match
-> Chat
```

The current app flow code lives in `src/screens/AppFlow.tsx`.

## Important Rules

- Do not recreate or rely on the old prototype brief. It was removed because it was historical and stale.
- Do not commit `.env`.
- Run `npm run lint` and `npx tsc --noEmit` after meaningful changes.
- If working against an existing Supabase project, check the SQL patch files in `supabase/` in addition to `supabase/schema.sql`.

## Current Architecture

- Frontend: Expo React Native + TypeScript
- Backend platform: Supabase Auth + Postgres + RLS
- No custom backend server yet
- External book search uses Open Library through `src/lib/bookSearch.ts`

## Likely Next Work

- Move Open Library search behind a Supabase Edge Function if client-side API traffic becomes too noisy.
- Add chat list previews and ordering by latest message.
- Add basic decline/block/report later before any public beta.
