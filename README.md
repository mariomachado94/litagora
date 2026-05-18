# Bookie

Mobile-first MVP for finding someone to talk to about the book you are actively reading.

## Start Here

For fresh development sessions:

1. Agent workflows should start with [`AGENTS.md`](AGENTS.md).
2. Human and agent handoff context lives in [`docs/project-overview.md`](docs/project-overview.md).
3. This README is the setup/run reference.

## Stack

- Expo React Native
- TypeScript
- Expo Router
- Supabase Auth, Postgres, Storage, and Realtime

## Local Setup

Install dependencies:

```bash
npm install
```

Create local environment variables:

```bash
cp .env.example .env
```

Fill in:

```bash
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
```

Start the app:

```bash
npm run web
```

For native targets:

```bash
npm run ios
npm run android
```

## Database

The initial schema draft lives in `supabase/schema.sql`. It covers profiles, books, active book state, library books, connection requests, matches, and messages.

If working against an existing hosted Supabase project, also check the SQL patch files in `supabase/`.

## Notes

The old `bookie-prototype-build-brief.md` document was removed. It had become stale historical context and was too easy for future sessions to mistake for current product truth.
