# Litagora TestFlight Roadmap

This file tracks the path from the current Expo app to external TestFlight testing. The roadmap is split into gates so the first validation build stays lean, while later public-beta hardening remains visible.

## Current State

- App name: `Litagora`
- iOS bundle ID: `com.mariomachado.litagora`
- Expo owner: `mariomachado`
- EAS project ID: `88edf187-32c5-42fe-8aa4-80541d63c9fa`
- Expo/EAS project slug: `bookie` for compatibility with the existing EAS project
- Apple Developer Program: active, already used for an iPhone development build
- EAS config: `eas.json` has `development`, `preview`, and `production` build profiles
- Production iOS build profile: `production` with `autoIncrement: true`
- Submit profile: `submit.production.ios.ascAppId` is set to `6783203358`
- OTA updates: not configured yet; `expo-updates`, `runtimeVersion`, and `updates.url` are not present
- iOS tablet support is disabled for the first validation build so the MVP is iPhone-scoped.

## References

- Expo EAS Build setup: https://docs.expo.dev/build/setup/
- Expo iOS submit guide: https://docs.expo.dev/submit/ios/
- Expo EAS Update overview: https://docs.expo.dev/eas-update/introduction/
- Apple add app record: https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app/
- Apple TestFlight test information: https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/
- Apple external testers: https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/
- Apple TestFlight overview: https://developer.apple.com/testflight/

## Gate 1: First TestFlight Build

Goal: get a valid Litagora build into App Store Connect/TestFlight as quickly as possible.

### App Identity

- [x] Rename app from Bookie to Litagora.
- [x] Set iOS bundle ID to `com.mariomachado.litagora`.
- [x] Keep Expo/EAS slug as `bookie` because the existing EAS project ID is tied to that slug.
- [x] Confirm the App Store Connect display name should be `Litagora`.
- [x] Disable `supportsTablet` for the first validation build because the MVP is iPhone-only.
- [x] Replace the default Expo iOS app icon. Defer splash/favicon/Android icon polish unless it blocks confidence.

### App Store Connect

- [x] Apple Developer Program enrollment is complete.
- [x] Create or confirm the explicit bundle identifier `com.mariomachado.litagora`.
- [x] Create the App Store Connect app record:
  - Name: `Litagora`
  - Platform: iOS
  - Bundle ID: `com.mariomachado.litagora`
  - SKU: `litagora`
- [x] Record the App Store Connect Apple ID (`ascAppId`) after the app record exists: `6783203358`.
- [x] Add `ascAppId` to `eas.json` under `submit.production.ios.ascAppId`.
- [ ] Complete any Apple agreements, tax, or banking prompts that block uploads or TestFlight access.

### Backend And Environment

- [x] Use a production Supabase project for friend testing because tester data should carry forward into public launch.
- [x] Keep the current working Supabase project as development data unless it is intentionally promoted.
- [ ] Confirm the target Supabase project has the current schema/patches needed by the app.
- [ ] Configure production Supabase Auth custom SMTP, authenticated sender DNS, email rate limits, and `litagora://**` redirects using [`docs/auth-email-production.md`](auth-email-production.md).
- [ ] Confirm Supabase Auth email signup, confirmation, signin, and password reset work for tester accounts.
- [x] Configure EAS environment variables for production builds:
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- [ ] Keep `.env` local only.

### Preflight

- [x] Run `npm run lint`.
- [x] Run `npx tsc --noEmit`.
- [ ] Run the app locally against the target Supabase project.
- [ ] Smoke-test the core loop with at least two accounts:
  - Signup/signin
  - Profile setup
  - Active book selection
  - Discover same-book reader
  - Send connection request
  - Accept connection request
  - Match creation
  - Chat send/receive

### Build And Submit

- [x] Confirm EAS CLI login and account:

```bash
npx eas-cli@latest whoami
```

- [x] Run a production iOS build:

```bash
npx eas-cli@latest build --platform ios --profile production
```

- Build artifact: https://expo.dev/artifacts/eas/gJwgPVxTX5Tin2UHKD0s1UBTmx8IyXGPiHFvJ9Fl-8c.ipa
- [x] Let EAS manage iOS signing credentials unless there is a specific existing certificate/profile to preserve.
- [x] Submit the successful production build:

```bash
npx eas-cli@latest submit --platform ios --profile production
```

- [x] Wait for Apple processing to finish.
- [x] Resolve any export compliance prompt. Current app config sets `ITSAppUsesNonExemptEncryption` to `false`.

## Gate 2: First Internal And Small External Test

Goal: validate the product loop with a small number of real users, without waiting for full public-launch polish.

### Repeat Build Runbook

Use the README's "Ship A TestFlight Build" section for the current repeatable EAS command sequence.

For the notification badge test build:

- Apply `supabase/apply-push-notification-badges.sql`.
- Deploy `supabase/functions/send-push-notification`.
- Ship a new production iOS build because badge permission and foreground badge handling are client binary changes.
- After Apple processing, add the build to TestFlight and verify app icon badges on a real iPhone.

### TestFlight Setup

- [ ] Add TestFlight test information:
  - Beta app description
  - Feedback email
  - Contact information
  - Demo account, if Apple cannot self-test signup/signin
  - "What to Test" notes for the current build
- [x] Add internal testers in App Store Connect.
- [x] Install through TestFlight on at least one real iPhone.
- [x] Verify app icon/name, permission prompts, auth, Supabase writes, chat, and notifications on a real iPhone.
- [x] Run a shortened TestFlight smoke test:
  - Launch fresh install
  - Signup/signin
  - Profile setup
  - Active book selection
  - One connection request/accept/match/chat path

### External Tester Rollout

- [x] Create an external tester group.
- [x] Add the build to the external group.
- [x] Submit for Beta App Review.
- [ ] After approval, invite a first cohort of 3-10 trusted testers by email.
- [ ] Track blockers from TestFlight feedback, Supabase logs, and user reports.
- [ ] Fix blockers with a new TestFlight build. EAS Update is not required yet.

## Gate 3: Public-Ready Beta Hardening

Goal: prepare for a wider TestFlight link or public-facing beta where polish, privacy, and operational speed matter more.

### Product And Asset Polish

- [ ] Replace all remaining default Expo image assets:
  - App icon
  - Splash icon
  - Adaptive Android icon assets
  - Favicon
- [ ] Revisit `supportsTablet`; disable tablet support if the UI is not tested on iPad.
- [ ] Confirm profile photo upload works outside local/dev testing.
- [ ] Confirm library/top shelf flows are stable enough for the wider tester promise.
- [ ] Deploy or verify push notification Edge Function if push notifications are part of the wider beta promise.
- [ ] Verify push token registration and notification delivery, if enabled.

### Backend And Operations

- [ ] Keep friend testing on production Supabase unless there is a concrete reason to make the data disposable.
- [ ] Create a separate staging Supabase project only when migration rehearsal or release QA needs justify it.
- [ ] Review [`docs/public-launch-infrastructure.md`](public-launch-infrastructure.md) and upgrade production Supabase/Resend as needed before public launch.
- [ ] Confirm Storage buckets/policies and RLS behavior for tester data.
- [ ] Decide how beta feedback and bugs will be tracked.
- [ ] Keep TestFlight "What to Test" notes updated for each build.

### EAS Update

EAS Update is deferred until after first validation unless fast JS/copy/style fixes become important. It allows compatible JS, copy, styling, and bundled asset changes without a new App Store build. Native dependency/config changes still require a new build.

- [ ] Install `expo-updates`.
- [ ] Run EAS Update configuration.
- [ ] Confirm `app.json` has `runtimeVersion` and `updates.url`.
- [ ] Add production channel configuration to `eas.json`.
- [ ] After the first update-enabled binary is on TestFlight, verify a harmless OTA update reaches a tester device.

Expected commands:

```bash
npx expo install expo-updates
npx eas update:configure
```

## Operating Rules During Beta

- Use a new EAS production build for native changes, permission changes, app icon/name changes, Expo SDK changes, dependency changes, bundle ID/signing changes, or App Store metadata tied to the binary.
- Use EAS Update only for compatible JS, copy, styling, and bundled asset changes after it is configured.
- Keep this roadmap updated after each external-state step so a new session can resume without reconstructing status.
