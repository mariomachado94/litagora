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
npx expo start --dev-client
```

For Android:

```bash
npx eas-cli@latest build --platform android --profile development
npx expo start --dev-client
```

## Ship A TestFlight Build

Use this when code, native config, permissions, dependencies, or bundled assets have changed and testers need a new iOS binary. The current iOS production profile is configured in `eas.json`, and App Store Connect submission uses the `production` submit profile.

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

For notification badge changes specifically, apply `supabase/apply-push-notification-badges.sql` and deploy the `send-push-notification` Edge Function before testing the new build.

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

Fill in the same Supabase project values used by the Expo app:

```bash
VITE_SUPABASE_URL=<same value as EXPO_PUBLIC_SUPABASE_URL>
VITE_SUPABASE_ANON_KEY=<same value as EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY>
```

Run locally:

```bash
npm run dev
```

Build for deployment:

```bash
npm run build
```

Before collecting signups against an existing hosted Supabase project, apply:

```bash
supabase/apply-launch-waitlist.sql
```

## Database

The initial schema draft lives in `supabase/schema.sql`. It covers profiles, books, active book state, library books, connection requests, matches, and messages.

If working against an existing hosted Supabase project, also check the SQL patch files in `supabase/`.

## Notes

The old `bookie-prototype-build-brief.md` document was removed. It had become stale historical context and was too easy for future sessions to mistake for current product truth.
