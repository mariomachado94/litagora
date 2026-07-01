# Litagora Project Overview

This is the product and architecture handoff for a fresh development session. Use `AGENTS.md` first for repo-specific instructions, then use this document for current product and system context.

## Product

Litagora is a mobile-first app for finding someone to talk to about the book you are currently active on.

The core product loop is:

```txt
Auth
-> Profile setup
-> Active book selection
-> Discover readers on the same active book
-> View profile
-> Send connection request
-> Accept connection request
-> Match
-> Chat
```

The product thesis is that books are the first-class identity and matching object. A user has exactly one active book at a time, and that active book is the primary discovery vector.

## Current State

The full core loop above is implemented in MVP form.

Implemented:

- Email/password auth through Supabase Auth.
- Profile setup with display name, age, and short bio.
- Active book selection using Open Library search.
- Lazy book persistence into the `books` table when a user selects a book.
- Discover view for profiles with the same active book.
- Profile detail from Discover.
- Connection request creation.
- Incoming Connection Requests view.
- Connection request profile detail.
- Accept connection request flow through a Postgres RPC that creates a match atomically.
- Chats list from matches.
- Chat thread with persisted text, photo, and GIF messages.
- Profile editing with profile photo upload through Supabase Storage.
- Library selection and display, including Top Book Shelf as a positioned subset.
- Optional connection request intro messages.

Still placeholder or rough:

- Open Library search is client-side for now; move it behind a Supabase Edge Function later if request identification, caching, or rate protection becomes necessary.
- UI is intentionally functional, not polished.

## Architecture

Stack:

- Expo React Native
- TypeScript
- Expo Router
- Supabase Auth
- Supabase Postgres with Row Level Security
- Supabase generated Data API via `supabase-js`

There is no custom backend server right now. The app talks directly to Supabase. This is intentional for MVP speed.

Use server-side logic later when needed:

- Postgres RPC for atomic database actions, especially accepting connection requests and creating matches.
- Supabase Edge Functions for external APIs, secrets, push notifications, and privileged workflows.
- A custom backend only if Supabase functions become limiting.

Important files:

- `AGENTS.md`: first-stop repo instructions for fresh agent sessions.
- `README.md`: setup and run reference.
- `app/index.tsx`: route entry and auth/session gate.
- `src/screens/AppFlow.tsx`: current app flow screens and Supabase calls.
- `src/types/domain.ts`: app domain types.
- `src/lib/bookSearch.ts`: Open Library search and result normalization.
- `src/lib/useBookSearch.ts`: debounced book-search hook shared by active-book and top-book selection.
- `src/styles/appStyles.ts`: shared styles.
- `src/components/Screen.tsx`: shared screen wrapper.
- `src/lib/supabase.ts`: Supabase client setup.
- `supabase/schema.sql`: source-of-truth schema draft.

Frontend flow notes:

- Discover and Chats reload data when their tabs are focused. They use a small sequence/ref guard so stale async Supabase responses from rapid tab switching cannot overwrite the current visible state. The `hasVisible...Ref` checks are intentional: if a list already has visible rows, refetch quietly instead of blanking the tab with a loading state.
- Profile details, connection request details, chat threads, and active book changes are native stack pages, not in-place tab body swaps. Prefer stack navigation for new detail/edit flows unless there is a specific reason to keep a state-local subview.

Book search notes:

- Open Library is the current MVP default because its search is work-oriented, which better supports matching readers on the same human-intended book.
- Google Books is volume/edition-oriented. It may be useful later for richer edition metadata, ISBN lookup, retail links, or previews, but using it for active-book matching could fragment readers across editions, publishers, formats, summaries, and translations.
- Duplicate or confusing titles are partly unavoidable in book metadata. Many different works share titles, and external catalogs can include alternate editions, translations, adaptations, summaries, collected editions, and duplicate work records.
- Cover thumbnails help distinguish results. If confusion remains, prefer enriching and ranking Open Library results before switching APIs: show `first_publish_year`, show `edition_count`, consider language or publisher, and bias ranking toward exact title matches, known authors, covers, and higher edition counts.

## Database

Key tables:

- `profiles`: app-level user profile tied to `auth.users`.
- `books`: lazy local cache of externally sourced books.
- `user_book_profiles`: one active book per user.
- `user_library_books`: user book collection, including top-shelf position and profile badges.
- `connection_requests`: pending/accepted/declined connection requests anchored to a book.
- `matches`: durable 1:1 relationship after connection request acceptance.
- `messages`: text and image/GIF chat messages under a match.

Important design choices:

- Supabase Auth owns identity; `profiles.id` references `auth.users(id)`.
- Book search should be external, but selected books are lazily persisted locally.
- Active book state is separate from profile identity.
- Connection requests and matches preserve the original book context even if users later change active books.
- RLS is enabled on all product tables.

SQL patch files for existing hosted Supabase projects:

- `supabase/apply-grants.sql`
- `supabase/apply-book-update-policy.sql`
- `supabase/apply-match-insert-policy.sql`
- `supabase/apply-accept-connection-request-rpc.sql`
- `supabase/apply-match-uniqueness-and-rpc-only.sql`
- `supabase/apply-user-library-books.sql`
- `supabase/apply-push-notification-badges.sql`
- `supabase/apply-chat-media.sql`

These were added because the Supabase project was created with automatic table exposure disabled. Fresh schema setup should use `supabase/schema.sql`.

## Known Issues And Follow-Ups

High priority:

- Move Open Library search behind a Supabase Edge Function if client-side API traffic becomes too noisy.

Product depth:

- Add chat list previews and ordering by latest message.
- Add basic decline/block/report later before any public beta.

Technical cleanup:

- Split `src/screens/AppFlow.tsx` into feature screen files when it becomes painful again.
- Add typed database definitions generated from Supabase once schema stabilizes.
- Consider moving repeated Supabase operations into small data-access helpers.

Documentation:

- Keep `AGENTS.md` short and operational.
- Keep this overview high-level and current.
- Keep `README.md` focused on setup, running, and environment prerequisites.

## Development Notes

Local setup:

```bash
npm install
cp .env.example .env
npm run web
```

For Expo Go on a phone:

```bash
npx expo start
```

Use tunnel mode if LAN discovery fails:

```bash
npx expo start --tunnel
```

Validation commands:

```bash
npm run lint
npx tsc --noEmit
```

Current useful git commits:

- `a79946c` - initial Expo/Supabase scaffold.
- `5ff0b15` - core Litagora flow.
