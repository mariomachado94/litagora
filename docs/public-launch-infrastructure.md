# Public Launch Infrastructure

This is the subscription-tier checklist for moving Litagora from TestFlight/friend testing toward a
public launch. Re-check provider pricing and limits before launch because quotas change.

## Current Recommendation

- Cloudflare: keep Free for DNS, email routing, and simple redirects.
- Resend: check usage before launch; upgrade if expected auth email volume can exceed Free limits.
- Supabase: upgrade the production project to Pro before public launch.

## Cloudflare

Current role:

- Authoritative DNS for `litagora.app`.
- DNS records for Resend on `auth.litagora.app`.
- Email Routing for `feedback@litagora.app`.
- Future simple redirects between `www.litagora.app` and `litagora.app`.

Free tier is acceptable for the current launch shape. The setup is low-risk because Cloudflare is
not storing product data and the expected feedback email volume is small. Upgrade only if Litagora
needs advanced WAF rules, stronger analytics, paid Workers capacity, enterprise support, or another
paid Cloudflare feature.

Keep this split:

```txt
auth.litagora.app       -> Resend/Supabase auth email sending
feedback@litagora.app   -> Cloudflare Email Routing to the owner inbox
litagora.app            -> future landing page canonical domain
www.litagora.app        -> future redirect to litagora.app
```

## Resend

Current role:

- SMTP provider for Supabase Auth confirmation and password reset emails.
- Sending domain: `auth.litagora.app`.
- Suggested sender: `no-reply@auth.litagora.app`.

Free tier is fine for development and small TestFlight cohorts. Before public launch, check the
current monthly and daily sending limits in Resend and compare against expected signup/reset volume.
Upgrade before launch if a small announcement, app review cycle, or tester invite wave could hit the
daily cap.

Operational checks:

- DNS records for `auth.litagora.app` remain verified in Resend.
- Link tracking is disabled for Supabase Auth emails if Resend offers it on the active plan.
- Resend logs show successful delivery for signup confirmation and password reset.
- Bounce and suppression events are reviewed before each wider invite wave.

## Supabase

Current role:

- Production Auth, Postgres, RLS, Storage, Realtime, RPCs, and Edge Functions.
- Holds real user accounts, profiles, books, requests, matches, messages, and media.

Upgrade the production project to Pro before public launch. Supabase is the primary production data
system, and Free is better suited to development or small beta use. The main launch reasons to
upgrade are:

- Avoid production project pausing from low activity.
- Get production-grade backup/download options and a better recovery posture.
- Access support if auth, database, storage, or realtime issues affect users.
- Give the production database more headroom for real usage.

Before public launch:

- Upgrade only the production Supabase project; keep the development project on Free unless needed.
- Confirm custom SMTP is enabled and auth email limits are appropriate for launch traffic.
- Review Security Advisor and Performance Advisor.
- Confirm RLS, Storage policies, and Edge Function secrets on production.
- Run the full production smoke test with two accounts after upgrading.

## Launch Gate

Do not open a public signup path until these are true:

- Cloudflare DNS and feedback routing are healthy.
- Resend sending volume is comfortably above the expected launch day need.
- Supabase production is on Pro or there is an explicit decision accepting Free-tier risk.
- Auth confirmation and password reset work on a TestFlight build against production.
- The production smoke test in `docs/backend-environments.md` passes.
