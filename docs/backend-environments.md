# Backend Environments

Litagora should use two Supabase backends for the current beta path:

- Development: local work, dev clients, throwaway data, and schema iteration.
- Production: TestFlight friend testing, public launch, and real user data.

Do not add a permanent staging backend yet. Add one later only when migration rehearsal, high-risk backend changes, or wider QA needs justify the extra operational cost.

## Data Policy

Friend-test data is production data. Accounts, profiles, matches, chats, media, and feedback created by the small TestFlight group should be allowed to carry forward into public launch.

Use clearly named test accounts only when needed for smoke tests, and delete them before wider rollout if they create noise.

## Production Supabase Setup

Create or confirm a production Supabase project before inviting friend testers.

Apply the current database shape:

1. Use `supabase/schema.sql` as the source of truth for a fresh project.
2. If the project already exists, review the focused SQL patches in `supabase/apply-*.sql` and apply every patch that is not already represented in the project.
3. Confirm Storage buckets and policies used by profile photos, chat media, and GIF/photo messages.
4. Deploy `supabase/functions/send-push-notification` and configure its secrets if notifications are part of the test build.

Production Auth should allow the signin methods promised to testers. For the current app, confirm email/password signup and signin with at least two accounts.

Production Auth email must use custom SMTP before inviting tester cohorts. Supabase's default
sender is only suitable for development and has a very low project-wide sending limit. Use
[`docs/auth-email-production.md`](auth-email-production.md) for the SMTP, rate-limit, redirect, and
smoke-test runbook.

Before a public launch, review [`docs/public-launch-infrastructure.md`](public-launch-infrastructure.md)
for the current Cloudflare, Resend, and Supabase tier recommendations.

## App Environment Variables

Local development uses `.env` or `env/dev.local`, which must stay uncommitted:

```bash
EXPO_PUBLIC_SUPABASE_URL=<development project URL>
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<development publishable key>
EXPO_PUBLIC_EAS_PROJECT_ID=88edf187-32c5-42fe-8aa4-80541d63c9fa
```

Local production smoke tests use `env/prod.local`, which must also stay uncommitted:

```bash
EXPO_PUBLIC_SUPABASE_URL=<production project URL>
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<production publishable key>
EXPO_PUBLIC_EAS_PROJECT_ID=88edf187-32c5-42fe-8aa4-80541d63c9fa
```

Use the explicit scripts when switching backends locally:

```bash
npm run web:dev
npm run web:prod
npm run dev-client:dev
```

Use TestFlight for native production-backend testing. Expo dev-server mode can merge root `.env` values during bundling, so `web:prod` uses a production web export instead of `expo start --web`.

EAS production builds must use production Supabase values:

```bash
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value <production project URL>
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <production publishable key>
```

Before building for TestFlight, confirm the production values:

```bash
npx eas-cli@latest env:list --environment production
```

Before inviting testers, also confirm the production Supabase Auth redirect allow list includes:

```txt
litagora://**
```

## Supabase CLI Linking

The Supabase CLI links one project at a time. Link deliberately before applying SQL patches or deploying functions.

Link development:

```bash
npm run supabase:link:dev
```

Link production:

```bash
npm run supabase:link -- --project-ref <production-project-ref>
```

After linking, verify the target project before changing it:

```bash
npx supabase projects list
npm run supabase:functions:list
```

## Push Notification Flow

The notification path is:

```txt
App insert
-> public.messages or public.connection_requests
-> Postgres trigger
-> pg_net HTTP request
-> send-push-notification Edge Function
-> Expo Push API
-> recipient device
```

The Edge Function is deployed with Supabase JWT verification disabled because database triggers do not call it with a Supabase user JWT. The function still authenticates requests itself by checking:

```txt
Authorization: Bearer <PUSH_WEBHOOK_SECRET>
```

Set the secret on each Supabase project:

```bash
npx supabase secrets set PUSH_WEBHOOK_SECRET=<generated-secret>
```

Deploy or redeploy the function after linking the target project:

```bash
npm run supabase:functions:deploy:send-push
```

Create the production triggers with the project ref and a manually substituted secret:

```sql
create extension if not exists pg_net;

create or replace function public.send_push_notification_webhook()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
begin
  perform net.http_post(
    url := 'https://qjadkuoquooemqjoguft.supabase.co/functions/v1/send-push-notification',
    body := jsonb_build_object(
      'type', TG_OP,
      'table', TG_TABLE_NAME,
      'schema', TG_TABLE_SCHEMA,
      'record', to_jsonb(NEW),
      'old_record', null
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <PUSH_WEBHOOK_SECRET>'
    ),
    timeout_milliseconds := 5000
  );

  return NEW;
end;
$$;

drop trigger if exists push_message_created on public.messages;
drop trigger if exists push_connection_request_created on public.connection_requests;

create trigger push_message_created
after insert on public.messages
for each row
execute function public.send_push_notification_webhook();

create trigger push_connection_request_created
after insert on public.connection_requests
for each row
execute function public.send_push_notification_webhook();
```

Check delivery attempts from Postgres:

```sql
select *
from net._http_response
order by created desc
limit 10;
```

If responses are `401` with `UNAUTHORIZED_INVALID_JWT_FORMAT`, redeploy the function with `--no-verify-jwt`. If responses are `401` from the function itself, confirm the trigger header exactly matches `PUSH_WEBHOOK_SECRET`.

## Production Smoke Test

Before inviting friends, run the app against production and verify the core loop with two accounts:

1. Signup/signin.
2. Profile setup.
3. Active book selection.
4. Discover a same-book reader.
5. Send a connection request.
6. Accept the request.
7. Confirm the match appears.
8. Send and receive chat messages.
9. Upload a profile photo and chat media.
10. Verify push notifications if enabled.

Record any production-only setup gaps in `docs/testflight-roadmap.md`.
