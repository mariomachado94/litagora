# Production Auth Email

Litagora uses Supabase Auth for email/password signup, email confirmation, and password reset.
Do not use Supabase's default email sender for tester or production traffic. It is intended for
development and has a very low project-wide sending limit.

## Recommended Setup

Use Resend through Supabase Auth custom SMTP:

- DNS provider: Cloudflare for `litagora.app`.
- Sending subdomain: `auth.litagora.app`.
- Sender address: `no-reply@auth.litagora.app`.
- Feedback email: `feedback@litagora.app`, routed through Cloudflare Email Routing.
- Required DNS: Resend's SPF, DKIM, return-path, and DMARC records for the sending subdomain.

After Resend verifies the sending domain, configure Supabase:

1. Open the production Supabase project.
2. Go to Authentication > Settings > SMTP Settings.
3. Enable custom SMTP.
4. Use Resend's SMTP host, port, username, and API-key password.
5. Set sender email to `no-reply@auth.litagora.app`.
6. Set sender name to `Litagora`.
7. Go to Authentication > Rate Limits.
8. Set email sends to a beta-safe value, for example `300` per hour.
9. Keep per-recipient confirmation and reset throttling enabled.

Current DNS split:

```txt
auth.litagora.app       -> Resend/Supabase Auth sending
feedback@litagora.app   -> Cloudflare Email Routing to the owner inbox
litagora.app            -> future landing page canonical domain
www.litagora.app        -> future redirect to litagora.app
```

Before public launch, re-check Resend's current free-tier monthly and daily sending limits. Upgrade
if signup confirmation and password reset traffic can exceed those limits.

## Supabase Settings

For local Supabase config, `supabase/config.toml` mirrors the intended auth behavior:

```toml
[auth.rate_limit]
email_sent = 300

[auth.email]
enable_confirmations = true
max_frequency = "60s"
```

Hosted Supabase projects still need these settings applied in the dashboard or through the
Management API.

Supabase SMTP values:

```txt
Host: smtp.resend.com
Port: 465
Username: resend
Password: <Resend API key>
Sender email: no-reply@auth.litagora.app
Sender name: Litagora
```

## Redirects

The native app scheme is `litagora`. Add this redirect allow-list entry in the production Supabase
project:

```txt
litagora://**
```

Keep any development redirect URLs that are still needed for local smoke tests.

The app sends the current browser origin as the redirect target on web and the stable
`litagora://` scheme on native. The root route handles auth links that include Supabase session
tokens. Recovery links open the password reset screen; other auth links establish the session and
continue through the normal signed-in flow.

Apply the same redirect allow-list entry in development and production Supabase projects when
testing auth emails from a native build.

## Templates

Customize these Supabase Auth templates before public testing:

- Confirm signup
- Reset password
- Password changed notification

Template requirements:

- Use the Litagora sender name and a concise subject.
- Keep the Supabase `{{ .ConfirmationURL }}` link.
- State that the link expires and should only be used by the recipient.
- Avoid adding marketing content to transactional auth emails.

## Smoke Test

Run this against the production Supabase project and a TestFlight build:

1. Create a new account with a non-team email address.
2. Confirm the signup email is delivered quickly.
3. Tap the confirmation link from the phone email client.
4. Verify Litagora opens and lands in the signed-in flow.
5. Sign out.
6. Request a password reset.
7. Tap the reset link from the phone email client.
8. Verify Litagora opens to the new password screen.
9. Set a new password.
10. Verify the old password fails and the new password signs in.
11. Check provider logs for delivery, bounce, spam complaint, and suppression status.

If email is delayed or blocked, debug in this order: provider activity log, DNS authentication,
Supabase Auth logs, redirect allow list, then app deep-link handling.
