# Litagora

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
cp env/dev.example env/dev.local
cp env/prod.example env/prod.local
```

Fill `.env` and `env/dev.local` with development Supabase values. Fill `env/prod.local` with production Supabase values for local smoke tests. These local files are ignored by git.

```bash
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Use `KEY=value` syntax in env files, not `KEY: value`.

Start the app:

```bash
npm run web
```

For native targets:

```bash
npm run ios
npm run android
```

To explicitly choose the backend for local web smoke tests:

```bash
npm run web:dev
npm run web:prod
```

`web:prod` exports a production web bundle and serves it at `http://localhost:8099` so Expo dev-mode dotenv merging cannot fall back to local development values.

## Build A Development Client

Use this when the installed development build is too old for the current Expo SDK, native config, or dependencies.

Preflight:

```bash
npm run lint
npx tsc --noEmit
```

Build an installable iOS development client:

```bash
npx eas-cli@latest build --platform ios --profile development
```

Install the build from the EAS link or QR code on your iPhone, then start Metro for the development client:

```bash
npm run dev-client:dev
```

Use TestFlight for native production-backend testing. Expo dev-server mode can merge root `.env` values during bundling, so `web:prod` uses a production web export instead of `expo start --web`.

For Android:

```bash
npx eas-cli@latest build --platform android --profile development
npx expo start --dev-client
```

## Ship A TestFlight Build

Use this when code, native config, permissions, dependencies, or bundled assets have changed and testers need a new iOS binary. The current iOS production profile is configured in `eas.json`, and App Store Connect submission uses the `production` submit profile.

Friend testers use the production backend because their accounts, matches, chats, and media are intended to carry forward into public launch. Keep local development and dev-client testing pointed at the development Supabase project. The backend runbook lives in [`docs/backend-environments.md`](docs/backend-environments.md), and production auth email setup lives in [`docs/auth-email-production.md`](docs/auth-email-production.md).

Preflight:

```bash
npm run lint
npx tsc --noEmit
```

Confirm the EAS account:

```bash
npx eas-cli@latest whoami
```

Build the production iOS binary:

```bash
npx eas-cli@latest build --platform ios --profile production
```

When the build succeeds, submit it to App Store Connect:

```bash
npx eas-cli@latest submit --platform ios --profile production
```

After submission:

1. Wait for Apple processing in App Store Connect.
2. In TestFlight, add the processed build to the internal or external tester group.
3. Update "What to Test" for the build.
4. Install from TestFlight on a real iPhone and smoke-test the changed flow.

For notification, badge, or chat media changes specifically, apply the matching SQL patch in `supabase/` and deploy the `send-push-notification` Edge Function before testing the new build.

More TestFlight context lives in [`docs/testflight-roadmap.md`](docs/testflight-roadmap.md).

## Landing Page

The early-access landing page lives in `landing/`. It is a separate Vite + React app and is not part of the Expo app runtime.

Install dependencies:

```bash
cd landing
npm install
```

Create local environment variables:

```bash
cp .env.example .env
```

Fill in the Supabase project values for whichever backend the landing page should use. For production landing deploys and local production smoke tests, use the production Supabase project:

```bash
VITE_SUPABASE_URL=<Supabase project URL>
VITE_SUPABASE_ANON_KEY=<Supabase publishable or anon key>
```

Run locally:

```bash
npm run dev
```

Build for deployment:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run build
npm run preview
```

Before collecting signups against an existing hosted Supabase project, apply:

```bash
supabase/apply-launch-waitlist.sql
```

## Database

The initial schema draft lives in `supabase/schema.sql`. It covers profiles, books, active book state, library books, connection requests, matches, and messages.

If working against an existing hosted Supabase project, also check the SQL patch files in `supabase/`.

## Supabase CLI

The Supabase CLI is installed as a local dev dependency. Use the npm scripts so everyone runs the pinned project CLI instead of relying on a global install.

First-time setup on a machine:

```bash
npm install
npm run supabase:login
npm run supabase:link:dev
```

Check the linked remote function:

```bash
npm run supabase:functions:list
```

Apply an existing SQL patch to the linked hosted project:

```bash
npm run supabase:db:query -- --file supabase/apply-chat-media.sql
```

There is also a shortcut for the current chat media patch:

```bash
npm run supabase:db:apply:chat-media
```

Deploy the push notification Edge Function after changing `supabase/functions/send-push-notification`:

```bash
npm run supabase:functions:deploy:send-push
```

The push function is deployed with JWT verification disabled because database triggers authenticate with `PUSH_WEBHOOK_SECRET` instead of a Supabase user JWT.

The CLI links one Supabase project at a time. Before applying SQL patches or deploying functions to production, intentionally relink:

```bash
npm run supabase:link -- --project-ref <production-project-ref>
```

Do not use `supabase db push` for the existing `apply-*.sql` files unless they have been converted into timestamped migrations. This repo currently uses `supabase/schema.sql` as the fresh-project source of truth and focused patch files for existing hosted projects.

## Notes

The old `bookie-prototype-build-brief.md` document was removed. It had become stale historical context and was too easy for future sessions to mistake for current product truth.
