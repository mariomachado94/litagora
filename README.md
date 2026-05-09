# Bookie

Mobile-first MVP for finding someone to talk to about the book you are actively reading.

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

The initial schema draft lives in `supabase/schema.sql`. It covers profiles, books, active book state, top books, connection requests, matches, and messages.
