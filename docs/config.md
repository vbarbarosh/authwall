# Configuration

By default, Authwall does its best to configure flows, mailers,
and other integrations from whatever settings are present.
But when you explicitly ask for something — a specific mailer,
a specific sign-in flow, a specific cookie mode — Authwall
refuses to start unless that request is fully satisfied.

This is intentional: it prevents the situation where you believe
a setting took effect the way you wanted, but Authwall silently
fell back to a different option. An out-of-range number, an
unrecognized enum, or an unparseable boolean is a startup error,
not a silent default; an empty value means "use the default".

A variable reaches the configuration through its line in
`config/settings.yaml`. A settings file of your own, kept from an older
version, has no line for a variable added since: a variable that is set
and that the file does not read is a startup error too. Take the file of
the version you run, `docker run --rm vbarbarosh/authwall cat
config/settings.yaml`, and make your changes in it again.

Boolean variables (`AUTHWALL_SIGN_UP`, `AUTHWALL_COOKIE_SECURE`,
`AUTHWALL_CONFIRM_EMAIL_REQUIRED`, `AUTHWALL_PERSONAL_ACCESS_TOKENS`, and
`AUTHWALL_WEBSOCKETS`) share these values:

- True: `yes`, `on`, `true`, `1`, `y`.
- False: `no`, `off`, `false`, `0`, `n`.

Case and surrounding whitespace are ignored around recognized values; an empty
value uses the variable's default. Other values, including `enabled`, `disabled`,
and whitespace alone, are rejected. `AUTHWALL_RATE_LIMITING` is the
exception: `0` alone turns it off, and a word for off is rejected.

## Overview

| Varname                                                                     | Short description                                      |
|-----------------------------------------------------------------------------|--------------------------------------------------------|
| [`LISTEN`](#listen)                                                         | Bind address for the HTTP server                       |
| [`PORT`](#port)                                                             | HTTP listen port                                       |
| [`AUTHWALL_SECRET`](#authwall_secret)                                       | Root secret for sessions and CSRF protection           |
| [`AUTHWALL_LOGGER`](#authwall_logger)                                       | Log destination                                        |
| [`AUTHWALL_PASSWORD_MIN`](#authwall_password_min)                           | Minimum password length for new passwords              |
| [`AUTHWALL_BCRYPT_ROUNDS`](#authwall_bcrypt_rounds)                         | bcrypt cost for new password hashes                    |
| [`AUTHWALL_RATE_LIMITING`](#authwall_rate_limiting)                         | Enables or disables in-memory rate limiting            |
| [`AUTHWALL_SENTRY_DSN`](#authwall_sentry_dsn)                               | Sentry DSN for error reporting                         |
| [`AUTHWALL_SENTRY_ENVIRONMENT`](#authwall_sentry_environment)               | Sentry environment name                                |
| [`AUTHWALL_SENTRY_TRACES_SAMPLE_RATE`](#authwall_sentry_traces_sample_rate) | Optional Sentry tracing sample rate                    |
| [`AUTHWALL_PERSONAL_ACCESS_TOKENS`](#authwall_personal_access_tokens)       | Enables bearer tokens for API clients                  |
| [`AUTHWALL_WEBSOCKETS`](#authwall_websockets)                               | Proxies WebSocket connections to the upstream          |
| [`AUTHWALL_PUBLIC_URL`](#authwall_public_url)                               | Public base URL used for redirects and generated links |
| [`AUTHWALL_PUBLIC_PATHS`](#authwall_public_paths)                           | Public upstream paths that bypass sign-in              |
| [`AUTHWALL_OPTIONAL_AUTH_PATHS`](#authwall_optional_auth_paths)             | Public paths that receive auth headers when signed in  |
| [`AUTHWALL_UPSTREAM_URL`](#authwall_upstream_url)                           | Upstream application URL                               |
| [`AUTHWALL_UPSTREAM_MODE`](#authwall_upstream_mode)                         | Upstream proxy behavior mode                           |
| [`AUTHWALL_TRUST_PROXY`](#authwall_trust_proxy)                             | Which front proxies set `X-Forwarded-For`              |
| [`AUTHWALL_SET_HEADERS`](#authwall_set_headers)                             | Headers to add to upstream requests                    |
| [`AUTHWALL_UNSET_HEADERS`](#authwall_unset_headers)                         | Headers to remove from upstream requests               |
| [`AUTHWALL_DB`](#authwall_db)                                               | Database connection URI                                |
| [`AUTHWALL_SEED`](#authwall_seed)                                           | Bootstrap users created at startup                     |
| [`AUTHWALL_SEED_FILE`](#authwall_seed_file)                                 | A CSV or JSON file of seed users, passwords hashed     |
| [`AUTHWALL_COOKIE_DOMAIN`](#authwall_cookie_domain)                         | Session cookie domain                                  |
| [`AUTHWALL_COOKIE_NAME`](#authwall_cookie_name)                             | Session cookie name, for a second Authwall on a host   |
| [`AUTHWALL_COOKIE_PATH`](#authwall_cookie_path)                             | Session cookie path                                    |
| [`AUTHWALL_COOKIE_SAMESITE`](#authwall_cookie_samesite)                     | SameSite value for the session cookie                  |
| [`AUTHWALL_COOKIE_SECURE`](#authwall_cookie_secure)                         | Whether session cookies require HTTPS                  |
| [`AUTHWALL_ALLOWED_EMAILS`](#authwall_allowed_emails)                       | Exact email addresses allowed to sign in               |
| [`AUTHWALL_ALLOWED_DOMAINS`](#authwall_allowed_domains)                     | Email domains allowed to sign in                       |
| [`AUTHWALL_DENIED_EMAILS`](#authwall_denied_emails)                         | Email addresses denied sign-in, their +tags too        |
| [`AUTHWALL_DENIED_DOMAINS`](#authwall_denied_domains)                       | Email domains denied sign-in                           |
| [`AUTHWALL_CONFIRM_EMAIL_REQUIRED`](#authwall_confirm_email_required)       | Whether a confirmed email is required for access       |
| [`AUTHWALL_CONFIRM_EMAIL`](#authwall_confirm_email)                         | Email-confirmation channel: link, code, or both        |
| [`AUTHWALL_MAILER`](#authwall_mailer)                                       | Mailer provider selection                              |
| [`AUTHWALL_RESEND_KEY`](#authwall_resend_key)                               | Resend API key                                         |
| [`AUTHWALL_RESEND_FROM`](#authwall_resend_from)                             | Resend sender address                                  |
| [`AUTHWALL_MAILJET_KEY`](#authwall_mailjet_key)                             | Mailjet API key                                        |
| [`AUTHWALL_MAILJET_SECRET`](#authwall_mailjet_secret)                       | Mailjet API secret                                     |
| [`AUTHWALL_MAILJET_FROM`](#authwall_mailjet_from)                           | Mailjet sender address                                 |
| [`AUTHWALL_SES_KEY`](#authwall_ses_key)                                     | AWS access key id for SES                              |
| [`AUTHWALL_SES_SECRET`](#authwall_ses_secret)                               | AWS secret access key for SES                          |
| [`AUTHWALL_SES_REGION`](#authwall_ses_region)                               | AWS SES region                                         |
| [`AUTHWALL_SES_SESSION_TOKEN`](#authwall_ses_session_token)                 | Optional AWS session token for SES                     |
| [`AUTHWALL_SES_FROM`](#authwall_ses_from)                                   | AWS SES sender address                                 |
| [`AUTHWALL_SMTP_URL`](#authwall_smtp_url)                                   | Address of a mail server, its user and password        |
| [`AUTHWALL_SMTP_FROM`](#authwall_smtp_from)                                 | Sender address of mails through that server            |
| [`AUTHWALL_FLOWS`](#authwall_flows)                                         | Enabled sign-in flows                                  |
| [`AUTHWALL_SIGN_UP`](#authwall_sign_up)                                     | Allows public account registration                     |
| [`AUTHWALL_MAGIC_LINK`](#authwall_magic_link)                               | Magic-link and magic-code mode                         |
| [`AUTHWALL_GOOGLE_CLIENT_ID`](#authwall_google_client_id)                   | Google OAuth client id                                 |
| [`AUTHWALL_GOOGLE_CLIENT_SECRET`](#authwall_google_client_secret)           | Google OAuth client secret                             |
| [`AUTHWALL_GOOGLE_REDIRECT_URL`](#authwall_google_redirect_url)             | Google OAuth redirect URL                              |
| [`AUTHWALL_GITHUB_CLIENT_ID`](#authwall_github_client_id)                   | GitHub OAuth client id                                 |
| [`AUTHWALL_GITHUB_CLIENT_SECRET`](#authwall_github_client_secret)           | GitHub OAuth client secret                             |
| [`AUTHWALL_GITHUB_REDIRECT_URL`](#authwall_github_redirect_url)             | GitHub OAuth redirect URL                              |
| [`AUTHWALL_FACEBOOK_CLIENT_ID`](#authwall_facebook_client_id)               | Facebook OAuth client id                               |
| [`AUTHWALL_FACEBOOK_CLIENT_SECRET`](#authwall_facebook_client_secret)       | Facebook OAuth client secret                           |
| [`AUTHWALL_FACEBOOK_REDIRECT_URL`](#authwall_facebook_redirect_url)         | Facebook OAuth redirect URL                            |
| [`AUTHWALL_MICROSOFT_CLIENT_ID`](#authwall_microsoft_client_id)             | Microsoft OAuth client id                              |
| [`AUTHWALL_MICROSOFT_CLIENT_SECRET`](#authwall_microsoft_client_secret)     | Microsoft OAuth client secret                          |
| [`AUTHWALL_MICROSOFT_REDIRECT_URL`](#authwall_microsoft_redirect_url)       | Microsoft OAuth redirect URL                           |
| [`AUTHWALL_TWITTER_CLIENT_ID`](#authwall_twitter_client_id)                 | X OAuth client id                                      |
| [`AUTHWALL_TWITTER_CLIENT_SECRET`](#authwall_twitter_client_secret)         | X OAuth client secret                                  |
| [`AUTHWALL_TWITTER_REDIRECT_URL`](#authwall_twitter_redirect_url)           | X OAuth redirect URL                                   |
| [`AUTHWALL_DISCORD_CLIENT_ID`](#authwall_discord_client_id)                 | Discord OAuth client id                                |
| [`AUTHWALL_DISCORD_CLIENT_SECRET`](#authwall_discord_client_secret)         | Discord OAuth client secret                            |
| [`AUTHWALL_DISCORD_REDIRECT_URL`](#authwall_discord_redirect_url)           | Discord OAuth redirect URL                             |

<a id="listen"></a>
<a id="port"></a>

## Server

Where the Authwall HTTP server binds.

- `LISTEN` — bind address. Default: `127.0.0.1` when running from source; the published Docker image bakes in `LISTEN=::` so the container is reachable on every interface, over IPv6 and IPv4. Override to a specific address to bind to one interface; `0.0.0.0` is every interface over IPv4 alone. An empty value uses the default: `127.0.0.1` from source, and in the image its `::`, so a blank `LISTEN=` in an env file, or a Compose `LISTEN: ${LISTEN}` with nothing set, binds what an unset one binds. On a machine whose kernel has IPv6 off, `::` binds `0.0.0.0`.
- `PORT` — TCP port. Type: integer in `[1, 65535]`. Default: `3000`. A non-numeric or out-of-range value refuses to start.

These configure the local listener only; the externally visible URL is set separately via [AUTHWALL_PUBLIC_URL](#authwall_public_url).

Example:

```sh
LISTEN=::
PORT=8000
```

## AUTHWALL_SECRET

Root secret used to derive Authwall's session secret.

- Type: string
- Default: generated automatically and stored in `data/secret.key`
- Validation: must be at least 32 characters when set

Set this explicitly when secrets are managed by the runtime, orchestrator, or an external secret store.
If it is not set, Authwall loads `data/secret.key`;
if that file does not exist, Authwall generates a random secret and writes it there.
The setting replaces that file alone, not the folder: people's profile photos are in `/app/data/uploads`, so keep `/app/data` either way.

Rotating this value invalidates existing sessions and CSRF tokens. With mails sent by [SMTP](#smtp), the next start waits for the mail server's answer as with a new address.

> [!WARNING]
> If the value (env var or `data/secret.key`) is shorter than 32 characters, Authwall refuses to start.

Example:

```sh
AUTHWALL_SECRET=$(bin/random-secret)
```

## AUTHWALL_LOGGER

Where Authwall writes its log output.

- Type: enum
- Values: `daily`, `stdout` (an unrecognized value refuses to start)
- Default: `daily` when running from source; the published Docker image bakes in `AUTHWALL_LOGGER=stdout`

Use `daily` to write to a date-stamped file under `data/logs/`, named `app-YYYY-MM-DD.log` and rotated automatically when the date changes; a file is deleted after a year ([retention](#retention)).
Use `stdout` to write to standard output, which is the right choice for containerized deployments where a process supervisor or log collector picks up stdout.

Example:

```sh
AUTHWALL_LOGGER=stdout
```

<a id="authwall_password_min"></a>
<a id="authwall_bcrypt_rounds"></a>

## Passwords

Controls how Authwall accepts and stores passwords.

- `AUTHWALL_PASSWORD_MIN` — minimum length for new passwords (sign-up, password change, password reset). Type: integer in `[4, 32]`. Default: `8`. Existing shorter hashes continue to work on sign-in; the limit is only enforced when a password is set. The forms say it under the field. A new password is also at most 72 bytes, what bcrypt reads: 72 plain letters, fewer in other alphabets; a longer one is refused, a seed user's and `bin/password-hash`'s too.
- `AUTHWALL_BCRYPT_ROUNDS` — bcrypt cost factor for new password hashes and magic-code hashes. Type: integer in `[4, 31]`. Default: `12`. Each step roughly doubles hashing time; raising this hardens hashes against offline attacks but slows every sign-in proportionally.

> [!WARNING]
> If either value is out of range, Authwall refuses to start.

Example:

```sh
AUTHWALL_PASSWORD_MIN=12
AUTHWALL_BCRYPT_ROUNDS=13
```

## AUTHWALL_RATE_LIMITING

Toggles Authwall's built-in per-IP rate limiting.

- Type: string flag
- Values: `0` to disable; unset, empty, or a word for on (`yes`, `on`,
  `true`, `1`, `y`) leaves it enabled
- Default: enabled

A word for off, `off`, `false`, `no`, or any other value, refuses to start,
saying to write `0` or leave it unset: such a value kept rate limiting on,
the opposite of what it says.

When enabled, the following endpoints are rate-limited per client IP:

- Sign-in — 10 requests per 15 minutes.
- Sign-up — 5 requests per hour.
- Password reset — 5 requests per hour.
- Magic-link request — 5 requests per hour.
- Adding an address, and an email change request — 5 requests per hour.
- Another verification email — 5 requests per hour.
- A code to confirm it is you — 5 requests per hour.
- Personal access token creation — 5 requests per hour.
- Failed bearer-token validation — 20 requests per 15 minutes (returns `429` with `Retry-After`).
- Wrong magic-link or email-verification codes — 20 per 15 minutes, across addresses.

Counts are tracked in memory only, so they do not persist across restarts and are not shared between processes.
Disable rate limiting only in environments where requests are throttled by an upstream proxy or load balancer, or in tests where the limits would interfere.

Example:

```sh
AUTHWALL_RATE_LIMITING=0
```

<a id="authwall_sentry_dsn"></a>
<a id="authwall_sentry_environment"></a>
<a id="authwall_sentry_traces_sample_rate"></a>

## Sentry

Configures Sentry error reporting for the Node/Express process.

- `AUTHWALL_SENTRY_DSN` — enables Sentry when set: the project's DSN, as Sentry's Client Keys (DSN) page gives it, `https://<key>@o1.ingest.sentry.io/<project number>`. Leave unset to disable Sentry. A value that is not a DSN refuses to start, naming the variable and not its value: Sentry would have taken nothing from it.
- `AUTHWALL_SENTRY_ENVIRONMENT` — optional environment label, such as `production` or `staging`.
- `AUTHWALL_SENTRY_TRACES_SAMPLE_RATE` — optional performance tracing sample rate in `[0, 1]`. Leave unset to disable tracing.

Every error Authwall's error handler meets goes to Sentry, a refusal too,
such as a wrong password ([what reaches Sentry](errors.md#what-reaches-sentry)).
The person still gets Authwall's own answer. Cookies, request bodies, most
request headers and most values in a query string are taken out before an
event is sent ([the whole list](security.md#error-reporting)).
The error of a failing database query carries the query, not its values.
Sentry's own headers, `Sentry-Trace` and `Baggage`, go on no request
Authwall sends: not to the app behind, a sign-in provider or the mail
service. An app behind with a Sentry of its own starts its own trace.

Example:

```sh
AUTHWALL_SENTRY_DSN=https://public@example.ingest.sentry.io/1
AUTHWALL_SENTRY_ENVIRONMENT=production
AUTHWALL_SENTRY_TRACES_SAMPLE_RATE=0.05
```

<a id="authwall_personal_access_tokens"></a>

## AUTHWALL_PERSONAL_ACCESS_TOKENS

Enables personal access tokens for API clients.

- Type: boolean flag
- Values: `yes`, `no`, `true`, `false`, `on`, `off`
- Default: `false`

When disabled, Authwall does not expose the token management UI, does not
register the token management routes, and does not accept bearer tokens for
upstream authentication. A token of its own form, `awp_…`, is then answered
`401 Personal access tokens are disabled`, over HTTP and WebSockets alike,
and never reaches the app; any other `Authorization` is the app's.

When enabled, signed-in users can create tokens from the profile page. The raw
token is shown once, only a SHA-256 hash is stored, and API clients send it as:

```http
Authorization: Bearer awp_...
```

Valid bearer tokens authenticate proxied upstream requests and Authwall forwards
the same trusted `X-Auth-User` header it uses for browser sessions. Authwall
removes the bearer `Authorization` header before proxying the request.

Only a token of Authwall's own form, `awp_…`, is Authwall's. Any other bearer
token is the app's: it reaches the app untouched, counts as no failed attempt,
and the request is decided by its path and its session as if it carried none.

On a [public path](#authwall_public_paths) no token is checked, right or
wrong: the request reaches the app without it, and without `X-Auth-User`.

Bearer tokens also work against `GET /auth/status`, so an API client can
introspect the signed-in identity without holding a browser session. A
token is told who it is, not where its owner signs in: `sessions` and
`personal_access_tokens` come empty, and only a browser session sees them.

### What bearer tokens cannot do

Bearer tokens are intentionally **not** accepted by the `/auth/*` account
management endpoints — creating or revoking personal access tokens, revoking
browser sessions, changing email or password, deleting the account, and so on.
Those flows require an active browser session and a CSRF token. A leaked PAT
can act on the upstream app as its owner, but it cannot escalate by reshaping
the owner's authwall account.

### Usage from an API client

Once a user has minted a token from the profile page, an API client sends it
as the `Authorization` header on every request:

```sh
curl -H 'Authorization: Bearer awp_…' https://authwall.example.com/api/things
```

The same token works against `/auth/status` for identity introspection:

```sh
curl -H 'Authorization: Bearer awp_…' https://authwall.example.com/auth/status
```

To **rotate** a token, revoke the old one from the profile page and create a
new one. Authwall does not expose a regenerate endpoint by design; the explicit
revoke + create steps keep the audit log clear about what happened.

Example:

```sh
AUTHWALL_PERSONAL_ACCESS_TOKENS=true
```

<a id="authwall_websockets"></a>

## AUTHWALL_WEBSOCKETS

Enables proxying of WebSocket connections to the upstream app.

- Type: boolean flag
- Values: `yes`, `no`, `true`, `false`, `on`, `off`
- Default: `false`

When disabled, Authwall takes no upgrade: an `Upgrade: websocket` request is
answered as the plain HTTP request it also is, and reaches the upstream
without its `Upgrade` and `Connection` headers.

When enabled, Authwall accepts WebSocket upgrades (a `GET` with
`Upgrade: websocket`) on any path that isn't under `/auth/`, authenticates the
upgrade, sets the same trusted `X-Auth-User` header it uses for HTTP requests,
and forwards the upgrade to the upstream with `Connection: Upgrade` alone: the
client's `Keep-Alive`, `Proxy-Connection` and the headers its `Connection`
names stay with Authwall, as on HTTP. Any other upgrade, as `h2c` from
Java's HttpClient or `curl --http2`, is answered as a plain HTTP request, as
when disabled. So is a gateway's question about a WebSocket at
`/auth/sidecar`: the socket is that gateway's, and Authwall only says
whether the person may pass.

### Authenticating a WebSocket upgrade

Every WebSocket needs sign-in, a session or a personal access token, on every
path: a [public](#authwall_public_paths) or an
[optional auth](#authwall_optional_auth_paths) path admits guests over HTTP
only, and an upgrade there with neither is refused `401`. Every WebSocket that
opens carries `X-Auth-User`, on a public path too.

Browser clients authenticate with the signed `authwall.sid` session cookie that
Authwall sets after sign-in. Because browsers automatically attach cookies to
WebSocket handshakes, Authwall also requires the `Origin` header to match
the origin of `AUTHWALL_PUBLIC_URL`. With
[`AUTHWALL_COOKIE_DOMAIN`](#authwall_cookie_domain) set, a page of a host under
it opens a socket of its own host too: `https://notes.myapp.test` to
`wss://notes.myapp.test`, its port included. A page of one app is refused a
socket of another, `https://wiki.myapp.test` to `wss://notes.myapp.test`: an
open socket reads all the app sends on it.

```js
new WebSocket('wss://app.example.com/realtime');
```

Non-browser clients can authenticate with the `Authorization` header when
[`AUTHWALL_PERSONAL_ACCESS_TOKENS`](#authwall_personal_access_tokens) is
enabled. The client sets the header on the handshake:

```js
new WebSocket('wss://app.example.com/realtime', {
    headers: {Authorization: 'Bearer awp_…'},
});
```

Authwall validates the token, strips the `Authorization` header before
forwarding the upgrade, and shares the same failed-attempt rate limiter
used by HTTP bearer authentication. An `Authorization` that is not a token
of Authwall's own form, the app's own bearer token or `Basic`, is the app's:
the session cookie decides, and the header reaches the app, as on HTTP.

### When an open WebSocket ends

An open WebSocket ends with the credential it was opened with. Signing out,
revoking the session or the token, a password change or reset, and removing
the account close it as soon as that request is done. A credential removed any
other way, by another Authwall instance or in the database, closes it within
`websockets.recheck_seconds` of `config/settings.yaml`, 30 seconds by default.
A request that only reads, as a health probe or `/auth/status`, asks
nothing about the open sockets; a provider's return, which may replace a
session or take an address from a pending account, does.

Example:

```sh
AUTHWALL_WEBSOCKETS=true
```

## AUTHWALL_PUBLIC_URL

Public base URL for Authwall.
Authwall uses this value when building redirects and generated links that must point back to the Authwall service.

- Type: URL string
- Default: `http://127.0.0.1:3000`

Set this to the externally visible URL users and OAuth providers use to reach Authwall.
For production, this should usually be an HTTPS URL.

It must be an `http://` or `https://` URL with no user, no password, no
query and no fragment, all of which would go out in every mailed link;
anything else stops the start, naming the variable.
A trailing slash is dropped, so every link has one slash.

This value also drives the default of `AUTHWALL_COOKIE_SECURE`: when `AUTHWALL_PUBLIC_URL` starts
with `https://`, the session cookie's `Secure` attribute defaults to `true`
otherwise to `false`.

Example:

```sh
AUTHWALL_PUBLIC_URL=https://myapp.test
```

## AUTHWALL_PUBLIC_PATHS

Public upstream paths that bypass sign-in over HTTP. These paths are proxied to `AUTHWALL_UPSTREAM_URL` with or without a session and never receive the `X-Auth-User` header over HTTP. A WebSocket needs sign-in on them too, and carries `X-Auth-User` ([details](#authenticating-a-websocket-upgrade)).

- Type: list of path strings
- Default: the `public_paths` list in `config/settings.yaml`
- Delimiters: comma, semicolon, or newline

Entries may be exact paths or prefix entries ending in `/*`. For example, `/lib/*` matches `/lib/app.js` and `/lib/vendor/react.js`.

An entry that can never match a request stops the start, naming it and what to write: one with no leading `/`, a `*` anywhere but a final `/*`, a query, a `.` or `..` segment, a `//`, or a percent-encoded character, since a request is matched by its decoded path.

When `AUTHWALL_PUBLIC_PATHS` is set, it replaces the `public_paths` list from `config/settings.yaml`.

A public path asks nothing of the database: a public page still opens,
signed in or not, while the database is away or does not answer, and
`/auth/sidecar` still admits it. So a request for one does not count as a
use of the session, whose last use on the sessions page stays where it
was, nor of a [personal access token](#authwall_personal_access_tokens):
a token sent along is not checked, and stays with Authwall.

In a sidecar deployment, `/auth/sidecar` matches these paths, and those of `AUTHWALL_OPTIONAL_AUTH_PATHS`, against the path the reverse proxy sends in `X-Original-URI` (nginx) or `X-Forwarded-Uri` (Caddy). Without either header, or when the two, or two copies of one, name different paths, every path is protected.

Example:

```sh
AUTHWALL_PUBLIC_PATHS="/favicon.ico,/robots.txt,/lib/*,/designs/*"
```

## AUTHWALL_OPTIONAL_AUTH_PATHS

Public upstream paths that bypass sign-in for guests, but behave like private paths when a user is signed in. Anonymous requests are proxied without `X-Auth-User`; signed-in requests are proxied with `X-Auth-User`. Guests are let in over HTTP only: a WebSocket needs sign-in on them too ([details](#authenticating-a-websocket-upgrade)).

- Type: list of path strings
- Default: the `optional_auth_paths` list in `config/settings.yaml`
- Delimiters: comma, semicolon, or newline

Entries may be exact paths or prefix entries ending in `/*`. This is useful for a landing page that should render guest content for anonymous users and signed-in content for authenticated users at the same URL.

An entry that can never match a request stops the start, as for [`AUTHWALL_PUBLIC_PATHS`](#authwall_public_paths).

When `AUTHWALL_OPTIONAL_AUTH_PATHS` is set, it replaces the `optional_auth_paths` list from `config/settings.yaml`.

Example:

```sh
AUTHWALL_OPTIONAL_AUTH_PATHS="/,/landing/*"
```

## AUTHWALL_UPSTREAM_URL

URL of the upstream application protected by Authwall.
Every request whose path is not under `/auth` is proxied here.

- Type: URL string
- Default: `http://127.0.0.1:8080`

Use the URL that Authwall can reach from its own runtime environment.
In Docker Compose, this is usually a service URL such as `http://echo-server:8080`;
outside Docker it is often a loopback URL.

Inside a container, `localhost` is Authwall itself. An upstream at
Authwall's own address (the port it listens on at a host of this machine,
or the origin of `AUTHWALL_PUBLIC_URL`) stops the start, naming it; one that
reaches Authwall under another name is answered `508 Loop Detected`, at the
first request, where every request went round without end. The answer and
its log line name the setting, never its value.

It must be an `http://` or `https://` URL; anything else stops the start,
naming the variable, never printing the value, which may hold a password.

How requests reach the upstream:

- **Authenticated requests** — Authwall adds `X-Auth-User: <user_uid>` to the proxied request.
- **[Public paths](#authwall_public_paths)** are always proxied over HTTP, with or without a session, and never receive the `X-Auth-User` header there.
- **[Optional auth paths](#authwall_optional_auth_paths)** are proxied over HTTP without requiring sign-in. Anonymous requests receive no `X-Auth-User`; signed-in requests receive `X-Auth-User` and follow the same email-verification checks as private paths.
- **[WebSockets](#authenticating-a-websocket-upgrade)** need a session or a token on every path, public and optional ones too, and always receive `X-Auth-User`.
- **Other paths without a session** — the user is redirected to the sign-in page; no upstream request is made.

Example:

```sh
AUTHWALL_UPSTREAM_URL=https://internal-service:8080
```

## AUTHWALL_UPSTREAM_MODE

Controls how Authwall rewrites requests when forwarding them to its single
upstream, `AUTHWALL_UPSTREAM_URL`. Choose the mode by how many domains sit behind
Authwall.

- Type: enum
- Values: `direct`, `proxy` (case-insensitive; an unrecognized value refuses to start)
- Default: `direct`

Authwall always forwards to exactly one upstream and cannot route by domain on
its own. The mode decides whether that upstream is the app itself or a reverse
proxy that fans out to several apps:

```
direct   client → authwall → app
proxy    client → authwall → reverse proxy → apps
```

```mermaid
flowchart LR
    subgraph direct
        direction LR
        dc[client] --> da[authwall] --> dapp[app]
    end
    subgraph proxy
        direction LR
        pc[client] --> pa[authwall] --> prp["reverse proxy"] --> papps[apps]
    end
```

Use `direct` when **one** app sits behind Authwall. Authwall rewrites the
`Host` header to the domain of `AUTHWALL_UPSTREAM_URL`, so the app receives the
request as if it had been sent straight to it.

Use `proxy` when **several** domains sit behind Authwall. The upstream is a
reverse proxy (such as nginx or Caddy) that routes each domain to its own app.
Authwall preserves the client's original `Host` header so that proxy can tell
the domains apart, and additionally sends `X-Forwarded-For`, `X-Forwarded-Host`,
`X-Forwarded-Proto` and `X-Forwarded-Port`, set from the request it resolved
under [`AUTHWALL_TRUST_PROXY`](#authwall_trust_proxy). A client's own
`X-Forwarded-*` and `X-Real-IP` headers never reach the upstream, in either mode,
nor their underscore spellings (`X_Forwarded_For`), which PHP and Apache read as
the same, nor the other headers an upstream may re-decide the client, the host
or the path from: `Forwarded`, `X-Original-URL`, `X-Rewrite-URL`,
`X-Original-Host`, `X-Host`, `X-Client-IP`, `True-Client-IP`,
`CF-Connecting-IP`, `X-Cluster-Client-IP`, `X-ProxyUser-Ip`, `Client-IP`,
`X-Forwarded`, `Forwarded-For`, `X-Originating-IP`, `X-Remote-IP`,
`X-Remote-Addr`, `X-Original-Forwarded-For`, `Proxy-Client-IP`,
`WL-Proxy-Client-IP`, `Fastly-Client-IP`, `Fly-Client-IP`,
`X-Azure-ClientIP`, `X-Envoy-External-Address`, `DO-Connecting-IP`,
`X-AppEngine-User-IP`, `CF-Pseudo-IPv4`, `X-HTTP-Host-Override` and
`X-Original-URI`. It is a list: a header it does not name reaches the
upstream as the client sent it, so an app reads the client's address from
no header but `X-Forwarded-For`, which Authwall sets in proxy mode.
`X-HTTP-Method-Override` passes: Authwall judges a request by its path and its
credential, never by its method, so the method stays the upstream's business.

Example:

```sh
AUTHWALL_UPSTREAM_MODE=proxy
```

## AUTHWALL_SET_HEADERS

Headers to add to requests before Authwall forwards them to `AUTHWALL_UPSTREAM_URL`.

- Type: semicolon-separated `Header-Name=value` entries
- Default: none
- Validation: each header name and value must be valid for Node's HTTP client;
  a wrong entry stops the start, named by its number, never by its text

Use this for static headers the upstream expects on every proxied request.
Header values may be empty.
A header that frames the request or carries its connection (`Content-Length`,
`Transfer-Encoding`, `Connection`, `Keep-Alive`, `Upgrade`, `TE`, `Trailer`,
`Proxy-Connection`, `Sec-WebSocket-*`) stops the start, named by its entry's
number, here and in `AUTHWALL_UNSET_HEADERS`: Authwall sends those itself, and
a static `Content-Length` let a client's body reach the app as a request of
its own.
`X-Auth-User`, in any case or spelling, stops the start too, in either
setting: Authwall alone sets it, to the signed-in person's id
([security](security.md#the-x-auth-user-trust-boundary)). Set for every
request, it told the app every visitor was that person; taken away, that
nobody was.
A header set here replaces the client's copy in any case or spelling,
its underscore one too: PHP and Apache read `X_Team` as `X-Team`.

Outgoing headers are assembled in this order, so later steps override earlier ones:

1. Authwall adds `X-Auth-User` for authenticated, non-public-path requests.
2. `AUTHWALL_SET_HEADERS` entries are applied.
3. `AUTHWALL_UNSET_HEADERS` entries are removed.

Example:

```sh
AUTHWALL_SET_HEADERS='X-Team=notes;Authorization=Basic abc:def==;X-Empty='
```

## AUTHWALL_UNSET_HEADERS

Headers to remove from requests before Authwall forwards them to `AUTHWALL_UPSTREAM_URL`.
Removal happens last, after Authwall's own headers and `AUTHWALL_SET_HEADERS` have been
applied — see the order in [AUTHWALL_SET_HEADERS](#authwall_set_headers).

- Type: semicolon-separated header names
- Default: none
- Validation: each header name must be valid for Node's HTTP client

Use this to drop headers the upstream should not see — typically session cookies or upstream-trusted
authorization headers leaking through from the client.
A header goes in any case or spelling, its underscore one too:
`Remote-User` removes a client's `Remote_User`,
which PHP and Apache read as `Remote-User`.
Authwall already strips every `x-auth-*` header from incoming requests in middleware,
so client-supplied `X-Auth-User` cannot reach the proxy in any case.

Example:

```sh
AUTHWALL_UNSET_HEADERS='X-Forwarded-User;Remote-User'
```

## AUTHWALL_TRUST_PROXY

How Authwall decides the client IP from the `X-Forwarded-For` header. The IP
drives the per-IP rate-limit keys, the last-used IP on sessions and tokens,
the source IP in the audit log, and the `client=` of each request's
`[req_begin]` log line, which [`bin/log-summary`](cli.md#binlog-summary)
counts by, so trusting a header a client can forge is what makes those
spoofable.

- Type: `none`, `hops/N`, a comma list of trusted IPs/subnets/presets, or `any`
- Default: `hops/1`

- `none` trusts no proxy: use it when Authwall is directly reachable, so
  `req.ip` is always the real connection.
- `hops/N` trusts the N proxies in front of Authwall, whatever their addresses
  (`hops/1` for a single reverse proxy or load balancer, `hops/2` for a CDN in
  front of that, and so on).
- A list such as `10.0.0.0/8, loopback` trusts only proxies at those addresses,
  however many sit in a row. Presets are `loopback`, `linklocal` and
  `uniquelocal`. On a network with IPv6 a proxy may come from its IPv6
  address: list that one too.
- `any` trusts every hop, so the leftmost `X-Forwarded-For` entry is the
  client. It is safe only when the first proxy overwrites that header.

`none`, `hops/N` and `any` stand alone, never in a list. Anything else stops
startup. So do the values of the earlier form, each with its replacement:
`false` and `0` are now `none`, a number `N` is `hops/N`, and `true` is `any`.

An IPv4 client is always named by its IPv4 address: `::ffff:203.0.113.7`, as
a server listening on IPv6 or some proxies write it, is `203.0.113.7`.

The same value governs both HTTP requests and WebSocket upgrades. Deploy behind
a proxy that **overwrites** `X-Forwarded-For` and set this to the proxies you
actually run.

Example:

```sh
AUTHWALL_TRUST_PROXY=none
AUTHWALL_TRUST_PROXY=hops/2
AUTHWALL_TRUST_PROXY=10.0.0.0/8,loopback
```

## AUTHWALL_DB

Database connection URI.

- Type: connection URI
- Default: SQLite database at `data/db.sqlite3`
- Values: unset, `sqlite://...`, `mysql://...`, `postgres://...`, `postgresql://...`

Leave this unset for the default local SQLite database.
Set `sqlite://` with a file path to keep SQLite but use a different file (a
side deployment, or a database the test suite can own). Set `mysql://` or
`postgres://` when Authwall should use MySQL or PostgreSQL instead.
A SQLite path with no leading slash is read from the folder Authwall runs
in, `/app` in the Docker image. There its user writes `data/` alone: name a
file under it, as `sqlite://data/side.sqlite3`, or one in a folder mounted
for it. A file Authwall cannot make stops the start, on a line that names
`AUTHWALL_DB` and the file.
A `#`, `?` or `/` in the password is written as `%23`, `%3F` or `%2F`: a
URL the driver cannot read stops the start, named by its variable alone.

On MySQL and PostgreSQL each running copy of Authwall opens up to 10
connections under load. A database that allows fewer turns the next one
away, and the request waits for a connection the copy already holds: pages
load a little later, and nobody is signed out. Allow the database user 10
connections for every copy, beside whatever else shares its limit.

On a connection without TLS, MySQL 8 sends its public key for the
account's password at the account's first sign-in after the server's
start, and Authwall takes it as it comes: someone on the network path
could swap that key and learn the password. Keep the database on a
network only Authwall reaches, as the shipped `docker-compose.yaml`
does.

Authwall makes a new SQLite file readable by its owner only (`0600`), and
leaves the mode of an existing one as it is. A file made by an earlier
version is `0644` under the usual umask: run `chmod 600` on it.

> [!WARNING]
> If the URI uses any other scheme, Authwall refuses to start.

Authwall must be able to write its database, and the start stops when it
cannot, naming what to fix and never a password: a SQLite file or the
folder it sits in that Authwall cannot write ("AUTHWALL_DB: the SQLite
file /var/lib/authwall/db.sqlite3 cannot be written"), or a MySQL or
PostgreSQL user without write grants, or a read-only database
("AUTHWALL_DB: user authwall cannot write to database authwall"). The
start checks it with a write it takes back.

A PostgreSQL database must be in UTF8, and the start stops on one in
another encoding, naming it ("AUTHWALL_DB: database authwall is in
LATIN1, and Authwall needs UTF8"), before it makes a table; see
[Database](deployment.md#database) for the way out.

A database the test suites made, which holds their `test_database_mark`
table, stops the start too, naming it, before anything is migrated or
seeded: their next run empties it, and an e2e run leaves accounts with
known passwords in it. Name an empty database.

Examples:

```sh
AUTHWALL_DB=sqlite:///var/lib/authwall/db.sqlite3
AUTHWALL_DB=mysql://authwall:<password>@mysql/authwall
AUTHWALL_DB=postgres://authwall:<password>@postgres/authwall
```

## AUTHWALL_SEED

Bootstrap users created at startup.
Authwall creates missing users,
and adds missing username or email identities to an existing user that
holds one of the seed's addresses, confirmed.
An account holding the seed's username and none of its addresses
confirmed may be a stranger's, who signed up with that name first:
the seed gives it nothing, and the log says `seed_user_left_alone`;
[`bin/account-remove`](cli.md#binaccount-remove) removes a stranger's.
An entry whose username and confirmed addresses are held by more than one
account names none of them: nothing changes, and the log says
`seed_user_owners_differ`, with the entry's place in the seed and the
account that holds each of them.
A seed with no address names its user by the username alone.
Entries with neither a username nor a valid email are logged and skipped.
Seeding is operator provisioning: it creates missing users and adds missing
identities even with [`AUTHWALL_SIGN_UP=false`](#authwall_sign_up).
It changes no password and removes nobody: a user taken out of the seed
still signs in. [`bin/password-set`](cli.md#binpassword-set) sets a new
password, and [`bin/account-remove`](cli.md#binaccount-remove) removes the
account.
The same users can come from a file instead,
[`AUTHWALL_SEED_FILE`](#authwall_seed_file); setting both stops startup.

- Type: compact string or JSON array
- Default: none

Compact format — `username:password:emails`, with multiple users separated by `;`:

- `:` separates the three fields per entry: `username`, `password`, `emails`.
- `,` separates multiple emails within the third field.
- `;` separates entries.
- Either `username` or `emails` may be empty, but not both.
- A password that holds `:` or `;` cannot be written this way: it goes in
  the JSON format. An entry of more than three fields, or one with no `:`,
  stops startup, named by its place in the seed and never quoted.

```sh
AUTHWALL_SEED='admin:change-me:admin@myapp.test;ops:change-me:ops1@myapp.test,ops2@myapp.test'
```

JSON format — an array of objects:

- `username` — string, optional if at least one email is present.
- `password` — string used when the user is created; one longer than 72
  bytes, what bcrypt reads, stops startup, named by its place in the seed.
- `emails` — string or array of strings; optional if `username` is present.
- `display_name` — optional string shown in the profile.

```sh
AUTHWALL_SEED='[{"username":"admin","password":"change-me","display_name":"Admin","emails":["admin@myapp.test"]}]'
```

A JSON seed that does not parse, or is not an array of objects, stops startup
with a message that quotes no part of it: the seed holds passwords.

## AUTHWALL_SEED_FILE

The seed users from a file, in place of [`AUTHWALL_SEED`](#authwall_seed):
one seed, two sources, and setting both stops startup. They are seeded the
same way: missing users are created, existing ones are left as they are. A
password is kept in the file only as its bcrypt hash, the form the database
stores, so the file holds no plain password.

- Type: path to a CSV or JSON file
- Default: none

The format is told by the text: a file that starts with `[` is JSON, any
other is CSV. Its fields:

- `username` — optional if at least one email is present.
- `emails` — one or more addresses; in CSV, separated by spaces or commas
  (quote the cell for commas).
- `display_name` — optional, shown in the profile.
- `password_hash` — a bcrypt hash that starts with `$2b$` or `$2a$` and a
  cost of `04` to `31`; empty for a user with no password.

A CSV starts with a header row that names `username`, `emails` and
`password_hash`, in any order, and may name `display_name`:

```
username,emails,display_name,password_hash
alice,alice@myapp.test,Alice,$2b$12$5L5bc20D5Pw8ojbI/FiwPOih6AI08HsdR71vgglDpTTxe9X0rGX3e
bob,,,$2b$12$RGEFicUo.RhlLMoygJs43ebk4hyWYf2VQFTNRNd8X.YF290yPT3km
```

JSON, an array of objects with the same fields:

```
[{"username": "alice", "emails": ["alice@myapp.test"], "password_hash": "$2b$12$5L5bc20D5Pw8ojbI/FiwPOih6AI08HsdR71vgglDpTTxe9X0rGX3e"}]
```

Authwall does not start, and says why, when the CSV header misses a column,
names one it does not know, or is not there; when a field is called
`password`; or when a `password_hash` is not a bcrypt hash Authwall can
check: one of another version, `$2y$` say, or of a cost out of range, would
make an account no password signs in to.

`bin/password-hash` makes a hash, with the configured cost, of the
password typed twice at its prompt or piped in; the image has it too:

```sh
bin/password-hash
docker run --rm -it vbarbarosh/authwall bin/password-hash
```

<a id="authwall_cookie_domain"></a>
<a id="authwall_cookie_name"></a>
<a id="authwall_cookie_path"></a>
<a id="authwall_cookie_samesite"></a>
<a id="authwall_cookie_secure"></a>

## Session cookie

Configures the session cookie Authwall sets after sign-in.

- `AUTHWALL_COOKIE_DOMAIN` — `Domain` attribute: a domain name, as `myapp.test` or `.myapp.test`. Default: unset; the cookie is scoped to the exact host of the response. A value with a port, a scheme or a path, as `myapp.test:3000`, refuses to start: no cookie could be set with it, and nobody could sign in. With [`AUTHWALL_PUBLIC_URL`](#authwall_public_url) set, so does a domain that does not hold its host, as `other.test` for `https://auth.myapp.test`: browsers keep no cookie of that domain from it. Unset, the public URL is a default no browser uses, and nothing is checked.
- `AUTHWALL_COOKIE_NAME` — the cookie's name. Default: `authwall.sid`. A second Authwall on the same host name, on another port, takes one of its own, as `authwall.tasks.sid`: a browser keeps one cookie per name and host whatever the port, and two Authwalls with one name sign each other out. It starts with `authwall.`: each Authwall keeps every `authwall.` cookie from its app, its own and the other's, so neither app gets the other's session. Any other name, or `authwall.erase`, refuses to start. Behind the nginx or Caddy sidecar recipes it is the gateway that removes the cookie: its pattern names this one, on a host with two Authwalls both. The key a confirmation is spent with is the cookie of this name with `.browser` after it, `authwall.sid.browser`, sent to Authwall's own pages on that host alone ([security](security.md)); the mark of a browser that signed in, which the limit of passwords per name spares, is the cookie of this name with `.mark` after it, `authwall.sid.mark`, the same way ([rate limiting](security.md#rate-limiting)).
- `AUTHWALL_COOKIE_PATH` — `Path` attribute. Default: `/`. Values that do not start with `/` are normalized to `/`.
- `AUTHWALL_COOKIE_SAMESITE` — `SameSite` attribute. Values: `lax`, `strict`, `none` (case-insensitive). Default: `lax`. An unrecognized value refuses to start. With `strict`, a link to the app on another site's page, as in webmail, a web chat or a search result, opens the sign-in page, though the person is still signed in: no browser sends the cookie with a visit another site starts. With `lax` the link opens the app's page.
- `AUTHWALL_COOKIE_SECURE` — `Secure` attribute. Values: `yes`, `no`, `true`, `false`, `on`, `off` (case-insensitive). Default: `true` when `AUTHWALL_PUBLIC_URL` starts with `https://`, otherwise `false`. Empty means unset (use the default); any other value refuses to start.

Modern browsers reject `SameSite=None` cookies that are not also `Secure`.

> [!WARNING]
> If `AUTHWALL_COOKIE_SAMESITE=none` is set without `AUTHWALL_COOKIE_SECURE=true`, Authwall refuses to start.

> [!WARNING]
> If `AUTHWALL_COOKIE_SAMESITE=strict` is set with a provider sign-in on (Google, GitHub, Microsoft, Facebook, X or Discord), Authwall refuses to start, naming the providers: the way back from a provider is a navigation the provider's page starts, and no browser sends a `SameSite=Strict` cookie with it, so no provider sign-in could finish.

> [!WARNING]
> If `AUTHWALL_COOKIE_SECURE=true` is set with an `http://` `AUTHWALL_PUBLIC_URL`, Authwall refuses to start, naming both: browsers keep no `Secure` cookie from a plain-http site (Safari not even from `localhost`), so nobody could sign in.

> [!WARNING]
> With `AUTHWALL_COOKIE_DOMAIN` set, the browser sends the session cookie to every host under that domain: a host Authwall does not stand in front of gets the session, and can act as its user. Set it only when every host under the domain is behind Authwall or trusted as it is ([cookies](deployment.md#cookies)). Every host under it is a place a sign-in may come back to, as the [`return`](security.md#open-redirect-protection) of a mailed link or a provider.

The cookie's `Max-Age` is fixed at 30 days and cannot be changed via env vars. A session ends 30 days after sign-in however often it is used; a cookie re-issued later keeps that deadline.

Example:

```sh
AUTHWALL_COOKIE_DOMAIN=myapp.test
AUTHWALL_COOKIE_PATH=/
AUTHWALL_COOKIE_SAMESITE=lax
AUTHWALL_COOKIE_SECURE=true
```

## Retention

How long Authwall keeps what it records, set in `config/settings.yaml` under
`retention`, in whole days; `0` keeps a kind forever. Any other value, `0.5`
or `abc`, refuses to start, naming the setting. Authwall deletes what is
past its time at startup and every hour after; the log says
`records_pruned`, with how many of each kind went. The same pass deletes,
whatever the retention, the passwords tried at sign-in over an hour old
and the browser marks no sign-in renewed for 400 days
([rate limiting](security.md#rate-limiting)): they count for nothing.

- `ended_days` — sessions, sign-in links and codes, verification, reset and
  email-change tokens, and personal access tokens, counted from when each
  expired, was used or was revoked. Default: `1`.
- `history_days` — the sign-in history (`auth_events`, with each event's IP,
  browser and address, a deleted account's too) and the daily log files,
  `app-YYYY-MM-DD.log` under `data/logs/`. Default: `365`.

Strangers' sessions, with nobody signed in, also stop at 1,000,000: past
that, the ones unused the longest go every minute, whatever `ended_days`
says, and the log says `sessions_anonymous_trimmed`, with how many went
([why](security.md#sessions-and-cookies)).

A log collector reading stdout keeps its own copy, for as long as it is
set to.

<a id="authwall_allowed_emails"></a>
<a id="authwall_allowed_domains"></a>
<a id="authwall_denied_emails"></a>
<a id="authwall_denied_domains"></a>

## Access rules

Restricts which email addresses may sign in.
All four variables are comma-separated lists. Comparison is case-insensitive (values are normalized to lowercase), and the same for both Unicode spellings of an accented letter, `é` as one character or as an `e` and an accent. Empty lists are ignored.
A domain entry is a domain name alone, as `corp.test`: one that is not, as `@corp.test`, `*.corp.test`, `https://corp.test` or `corp.test;other.test`, stops the start, naming the variable and the entry, as an address that is not one does.

The four lists are checked in a fixed priority order, where each higher-priority list can override the next:

1. **`AUTHWALL_DENIED_EMAILS`** — highest priority. Listed addresses are always denied, and so are their `+tag` variants at any domain (`fired+anything@myapp.test`), which most mail hosts deliver to the same mailbox, and the other spellings of that mailbox: its domain with a final dot (`fired@myapp.test.`), in Unicode or in punycode, and at Gmail `googlemail.com` for `gmail.com`, with or without dots in the name (`f.ired@googlemail.com` for `fired@gmail.com`). An address listed with a tag denies the same mailbox: `fired+work@myapp.test` denies `fired@myapp.test` and every tag of it. So people who share one mailbox by its tags, `team+ann@myapp.test` and `team+bob@myapp.test`, are denied together.
2. **`AUTHWALL_ALLOWED_EMAILS`** — next. Listed addresses are always allowed, which is how you make per-address exceptions to `AUTHWALL_DENIED_DOMAINS`. Each is allowed exactly as listed, not with a `+tag`, a final dot or `googlemail.com` for `gmail.com`; at `gmail.com` and `googlemail.com` the dots and `+tag` of the name do not count.
3. **`AUTHWALL_DENIED_DOMAINS`** — block whole domains and every domain under them: `myapp.test` denies `mail.myapp.test` too, and not `notmyapp.test`. A domain is denied in its other spellings as an address is, `gmail.com` and `googlemail.com` each with the other.
4. **`AUTHWALL_ALLOWED_DOMAINS`** — allow whole domains, each exactly: `myapp.test` admits no one at `mail.myapp.test`, nor at `myapp.test.`.

When neither allow list is set, only the deny lists are enforced and everything else is allowed.
When either allow list is set, the default flips to deny — addresses not matched by any rule are rejected.
When the deny lists take away every entry of the allow lists, as `AUTHWALL_DENIED_DOMAINS=corp.test` beside `AUTHWALL_ALLOWED_DOMAINS=corp.test` or `eng.corp.test`, nobody can sign in, and Authwall refuses to start, naming each entry and the one that denies it (`eng.corp.test by corp.test`).

When any email or domain allow/deny rule is configured, new registrations cannot
include a username; use an enabled email or OAuth sign-up flow instead. An
existing account is admitted, at a new sign-in by any method and with the
sessions and tokens it already holds alike, only when every verified email passes
these rules and it has a way to meet them: a verified email; a linked account at
an enabled OAuth provider whose emails admit it as its sign-in does (below),
the ones it gave at its last sign-in, confirmed or not, kept for every session
and token; or, while
`AUTHWALL_CONFIRM_EMAIL_REQUIRED` holds it at confirmation, a pending email the
rules admit. A username alone is none of these, and with
confirmation off a pending email is not either. With no email access rules,
username sign-up and sign-in work as usual.

An OAuth sign-in is judged by every address the provider gives, and GitHub
gives several: one a deny list names refuses it, and one outside the allow
lists is left out. The account comes in by the addresses that pass, and
needs one of them; it never holds the others, nothing is mailed to them,
and they never find or join another account. With
`AUTHWALL_ALLOWED_DOMAINS=corp.test`, a GitHub account that lists
`mia@corp.test` and `mia@home.test`, both verified, signs in to an account
that holds `mia@corp.test` alone.

Every sign-in, by any method, also checks every verified address the account
already holds, not only the one presented: an account that holds a denied
address cannot sign in through another address or a linked provider. Email and
password sign-in answers such a refusal as a wrong password, so it never
confirms the password. A sign-in link or code refused this way stays
unspent: the same one signs in once the rules let the account in.

An account the rules come to refuse after a restart is refused with its
sessions and tokens still stored: the browser is sent to the sign-in page,
which says why, a token gets 403. Removing the rule and restarting lets them
back in, with nothing to sign in to or make anew
([security](security.md#access-control)).

Because a username alone can never satisfy these rules, they need a flow that
brings an email in: `email`, a magic-link mode, or an OAuth provider. With
`AUTHWALL_FLOWS=username` and any rule set, Authwall refuses to start and names
the variables involved.

An allow list admits addresses, and an address typed into email sign-up is
proof of nothing until it is confirmed. So with `AUTHWALL_ALLOWED_EMAILS` or
`AUTHWALL_ALLOWED_DOMAINS` set and the email flow enabled, Authwall refuses to
start when `AUTHWALL_CONFIRM_EMAIL_REQUIRED=false`, or when
`AUTHWALL_CONFIRM_EMAIL` is off. Leave it unset with confirmation on (it then
resolves to enabled), or disable the email flow with the `AUTHWALL_FLOWS` the
refusal names when one starts: an empty `AUTHWALL_FLOWS` is the automatic
choice, which turns the email flow on again by the mailer. Facebook's address
comes in pending the same way ([Facebook](oauth-providers.md#facebook)): with
an allow list and Facebook enabled, unset resolves to enabled and `false`
refuses to start. Magic links and the other providers bring in only addresses
they have verified.

A username sign-in refused by these rules answers *"Invalid username or
password"*, exactly as a wrong password does, so the form cannot be used to
confirm a guessed password for an account it will never admit. The reason is
recorded instead: look for a `sign_in` / `failure` auth event whose `custom`
carries `no_verified_email` or `email_not_authorized` along with the address
that failed.

Implementation:

```js
async function authorize_email(email_normalized)
{
    // The rules name an address in its composed spelling; an account may hold
    // it in a Unicode spelling of its own (name_normalized_find).
    const email = email_normalized.normalize('NFC');
    const [_, domain] = email.split('@');
    const has_allowed_emails = config.access.allowed_emails.length > 0;
    const has_allowed_domains = config.access.allowed_domains.length > 0;

    // A denied address names a mailbox, and denies the addresses that reach
    // it: its +tag variants and its other spellings, bad+1@corp.test,
    // bad@corp.test. and bad@googlemail.com for bad@gmail.com.
    if (config.access.denied_emails.some(v => is_email_denied_by(email, v))) {
        throw new EmailNotAuthorized('Email is not allowed');
    }

    if (config.access.allowed_emails.includes(email)) {
        return;
    }

    // denylist (always enforced): the domain and the domains under it
    if (config.access.denied_domains.some(v => is_domain_denied_by(domain, v))) {
        throw new EmailNotAuthorized('Email domain is not allowed');
    }

    if (has_allowed_domains && config.access.allowed_domains.includes(domain)) {
        return;
    }

    // allowlist default deny, past every deny rule: unlisted, not denied
    if (has_allowed_domains) {
        throw new EmailNotAuthorized('Email domain is not allowed', {outside_allow_list: true});
    }

    if (has_allowed_emails) {
        throw new EmailNotAuthorized('Email is not allowed', {outside_allow_list: true});
    }
}
```

Examples:

Only one address can sign in; everyone else is denied:

```sh
AUTHWALL_ALLOWED_EMAILS=admin@myapp.test
```

A small allowlist — these three addresses can sign in, nobody else:

```sh
AUTHWALL_ALLOWED_EMAILS=alice@myapp.test,bob@myapp.test,carol@myapp.test
```

Anyone at `myapp.test` can sign in, except one banned address — `DENIED_EMAILS` overrides `ALLOWED_DOMAINS`:

```sh
AUTHWALL_ALLOWED_DOMAINS=myapp.test
AUTHWALL_DENIED_EMAILS=fired@myapp.test
```

<a id="authwall_confirm_email_required"></a>
<a id="authwall_confirm_email"></a>

## Email confirmation

Controls whether Authwall asks users to confirm an email address, and how the confirmation message is delivered.

- `AUTHWALL_CONFIRM_EMAIL_REQUIRED` — whether a confirmed email is required to reach the protected app. Type: boolean flag. Values: `yes`, `no`, `true`, `false`, `on`, `off`. Default: unset, which resolves to enabled whenever the email sign-in flow is enabled, or Facebook is with an allow list, and `AUTHWALL_CONFIRM_EMAIL` sends a confirmation; with it off, unset resolves to disabled. When enabled, users without a confirmed email are held at the confirmation step instead of being proxied upstream; an account with no address at all, a username sign-up or one from before the email flow, is asked there for one, and the link goes to it. When disabled, nobody is asked to confirm: an address stays with the account that signed up with it, and moves only to someone who proves the mailbox ([security](security.md#access-control)).
- `AUTHWALL_CONFIRM_EMAIL` — confirmation delivery mode. Type: enum. Values: `auto`, `off`, `disabled`, `link`, `code`, `link_and_code`. Default: `auto`.

How each `AUTHWALL_CONFIRM_EMAIL` value behaves:

- `auto` — enabled when a mailer is configured, otherwise disabled. The default channel is `link_and_code`.
- `off` / `disabled` — email confirmation is disabled: a sign-up, by email or with Facebook, gets a plain welcome with no link and no code, and is never held for confirmation. An address added later from the profile is still confirmed, by its link alone.
- `link` — confirmation emails contain only a clickable link.
- `code` — confirmation emails contain only a one-time code that the user types into the confirmation page. The link is refused.
- `link_and_code` — confirmation emails contain both.

Any value outside the list above stops the start, naming the variable and the values it takes.

> [!WARNING]
> If `AUTHWALL_CONFIRM_EMAIL` is one of `link`, `code`, or `link_and_code` but no mailer is configured, Authwall refuses to start.

> [!WARNING]
> If `AUTHWALL_CONFIRM_EMAIL_REQUIRED` is enabled while neither the email sign-in flow nor Facebook is enabled, Authwall refuses to start.

> [!WARNING]
> If `AUTHWALL_CONFIRM_EMAIL_REQUIRED` is enabled while `AUTHWALL_CONFIRM_EMAIL` sends no confirmation (`off`, `disabled`, or `auto` with no mailer), Authwall refuses to start: nobody could ever meet it.

> [!WARNING]
> If `AUTHWALL_CONFIRM_EMAIL_REQUIRED` is disabled, or `AUTHWALL_CONFIRM_EMAIL` is off, while an allow list (`AUTHWALL_ALLOWED_EMAILS`, `AUTHWALL_ALLOWED_DOMAINS`) is set and the email sign-in flow or Facebook is enabled, Authwall refuses to start.

Turning the requirement on later, by `AUTHWALL_CONFIRM_EMAIL_REQUIRED` or by setting up a mailer where there was none, holds every account with no confirmed address at the confirmation from its next request: its owner asks for the mail there and confirms. An account that was in use before keeps its address until then ([security](security.md#access-control)).

A few related knobs are not exposed as environment variables and are tuned in `config/settings.yaml` under `confirm_email`: `expires_minutes` (default `15`), `code_length` (default `6`), `max_attempts` (default `5`), and `resend_cooldown_seconds` (default `60`; a mail that failed to send holds none). Across codes, an address gets 10 wrong codes per hour ([security](security.md#rate-limiting)).

Example:

```sh
AUTHWALL_CONFIRM_EMAIL_REQUIRED=true
AUTHWALL_CONFIRM_EMAIL=code
```

## AUTHWALL_MAILER

Selects which mailer Authwall uses to send sign-in, confirmation, password-reset, magic-link, and notification emails.

- Type: enum
- Values: `auto`, `fake`, `resend`, `mailjet`, `ses`, `smtp` (an unrecognized value refuses to start)
- Default: `auto`

How each value behaves:

- `auto` — picks the first provider whose required env vars are all set, in this order: [Resend](#authwall_resend_key), [Mailjet](#authwall_mailjet_key), [Amazon SES](#authwall_ses_key), [SMTP](#authwall_smtp_url). If none is configured, falls back to `fake`.
- `fake` — drops every email instead of sending. Suitable for local development and tests; not safe for production because users will not receive confirmation or password-reset emails.
- `resend` / `mailjet` / `ses` — uses the named provider explicitly.
- `smtp` — uses the mail server named in [`AUTHWALL_SMTP_URL`](#authwall_smtp_url), one of your own or any that speaks SMTP.

> [!WARNING]
> When a provider is requested explicitly but not fully configured, Authwall refuses to start.

At the start and once a day Authwall asks the provider whether it takes the key; the question sends no mail. A new key it refuses stops the start: `No mail leaves: Resend refuses the key in AUTHWALL_RESEND_KEY: API key is invalid`. A key that worked once never does. Deleted or switched off since, it is the same error in the log and in [Sentry](#sentry), and only what needs a mail waits for a new key. To tell the two apart, the database keeps a SHA-256 hash of each key that worked, never the key; of a mail server's address, a hash that [takes Authwall's root secret too](#what-the-database-keeps-of-the-address).

A key that works is a line in the log, `[mail_key_accepted]`. A provider that does not answer in five seconds is one too, `[mail_key_unanswered]`: the start goes on, and the key is asked about again the next day and at the next start.

A mail server is not asked but tried: Authwall [connects to it and signs in](#the-check-at-the-start).

Amazon SES is asked for the account, `ses:GetAccount`. A key that may only send is denied it, which CloudTrail records, and counts as one that works.

Example:

```sh
AUTHWALL_MAILER=resend
```

<a id="authwall_resend_key"></a>
<a id="authwall_resend_from"></a>

## Resend

Configures the Resend mailer.
Both variables are required together; the provider is usable only when both are set.

- `AUTHWALL_RESEND_KEY` — Resend API key. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_RESEND_FROM` — Sender address used in the `From` header. Typically formatted as `"Display Name <noreply@myapp.test>"`. The domain must be verified in Resend.

With `AUTHWALL_MAILER=auto` (the default), Resend is selected automatically when both are set.

> [!WARNING]
> If `AUTHWALL_MAILER=resend` is requested explicitly without both, Authwall refuses to start.

Obtain the API key from Resend → API Keys.

Example:

```sh
AUTHWALL_RESEND_KEY=re_...
AUTHWALL_RESEND_FROM="Authwall <noreply@myapp.test>"
```

<a id="authwall_mailjet_key"></a>
<a id="authwall_mailjet_secret"></a>
<a id="authwall_mailjet_from"></a>

## Mailjet

Configures the Mailjet mailer.
All three variables are required together; the provider is usable only when all of them are set.

- `AUTHWALL_MAILJET_KEY` — Mailjet API key.
- `AUTHWALL_MAILJET_SECRET` — Mailjet API secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_MAILJET_FROM` — Sender address used in the `From` header. Typically formatted as `"Display Name <noreply@myapp.test>"`. The sender must be verified in Mailjet.

With `AUTHWALL_MAILER=auto` (the default), Mailjet is selected automatically when all three are set and Resend is not configured.

> [!WARNING]
> If `AUTHWALL_MAILER=mailjet` is requested explicitly without all three, Authwall refuses to start.

Obtain credentials from Mailjet → Account Settings → API Key Management.

Example:

```sh
AUTHWALL_MAILJET_KEY=...
AUTHWALL_MAILJET_SECRET=...
AUTHWALL_MAILJET_FROM="Authwall <noreply@myapp.test>"
```

<a id="authwall_ses_key"></a>
<a id="authwall_ses_secret"></a>
<a id="authwall_ses_region"></a>
<a id="authwall_ses_session_token"></a>
<a id="authwall_ses_from"></a>

## Amazon SES

Configures the Amazon SES mailer.
`AUTHWALL_SES_KEY`, `AUTHWALL_SES_SECRET`, and `AUTHWALL_SES_FROM` are required together; `AUTHWALL_SES_REGION` and `AUTHWALL_SES_SESSION_TOKEN` are optional.

- `AUTHWALL_SES_KEY` — AWS access key ID.
- `AUTHWALL_SES_SECRET` — AWS secret access key. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_SES_FROM` — Sender address used in the `From` header. Typically formatted as `"Display Name <noreply@myapp.test>"`. The sender (or its domain) must be verified in SES.
- `AUTHWALL_SES_REGION` — AWS region for the SES endpoint. Defaults to `us-east-1`.
- `AUTHWALL_SES_SESSION_TOKEN` — Optional AWS session token for temporary credentials (e.g. STS / assumed roles). Omit when using long-lived IAM access keys.

With `AUTHWALL_MAILER=auto` (the default), SES is selected automatically when `AUTHWALL_SES_KEY`, `AUTHWALL_SES_SECRET`, and `AUTHWALL_SES_FROM` are all set and neither Resend nor Mailjet is configured.

> [!WARNING]
> If `AUTHWALL_MAILER=ses` is requested explicitly without `AUTHWALL_SES_KEY`, `AUTHWALL_SES_SECRET`, and `AUTHWALL_SES_FROM`, Authwall refuses to start.

Obtain credentials from AWS IAM; verify the sender or its domain in the SES console for the chosen region.

Example:

```sh
AUTHWALL_SES_KEY=AKIA...
AUTHWALL_SES_SECRET=...
AUTHWALL_SES_REGION=us-east-1
AUTHWALL_SES_FROM="Authwall <noreply@myapp.test>"
```

<a id="authwall_smtp_url"></a>
<a id="authwall_smtp_from"></a>

## SMTP

Sends the mails through a mail server: your own, your company's, a relay beside Authwall, or a mail service by its SMTP address.
Both variables are required together; the mailer is usable only when both are set.

- `AUTHWALL_SMTP_URL` — where the server is, and the mailbox Authwall signs in with. Treat it as a secret: it holds the password.
- `AUTHWALL_SMTP_FROM` — who the mails come from: one address, alone or after a name, as `Notes <noreply@myapp.test>`. The server must let the mailbox send from it. A value with no address in it, or with two, refuses to start.

With `AUTHWALL_MAILER=auto` (the default), SMTP is selected automatically when both are set and neither Resend, Mailjet nor Amazon SES is configured.

> [!WARNING]
> If `AUTHWALL_MAILER=smtp` is requested explicitly without both, Authwall refuses to start.

How the address is written decides how the server is spoken to:

| Address                                    | Port, unless it names one | Encryption                                                                  |
|--------------------------------------------|---------------------------|-----------------------------------------------------------------------------|
| `smtps://user:password@mail.myapp.test`    | 465                       | TLS from the first byte                                                     |
| `smtp://user:password@mail.myapp.test`     | 587                       | STARTTLS, always: before it neither the password nor a mail leaves Authwall |
| `smtp://mail:25?tls=off`                   | 587                       | none, for a relay on a private network                                      |

- A server that offers no STARTTLS, or whose offer somebody between the two takes out, is turned away before anything is sent to it. `?tls=off` is the only way to send without TLS. With it everything goes readable to whoever is on the way, the links that sign people in and a password in the address too: keep it to a network where nobody else is.
- Leave the user and the password out, both of them, where the server asks for none.
- Write a `#`, `?`, `/`, `%`, `:` or `@` of the user or the password as `%23`, `%3F`, `%2F`, `%25`, `%3A` or `%40`: the mailbox `notes@myapp.test` is `notes%40myapp.test`.
- `tls=off` is the only parameter. Any other one refuses to start, and so does an address Authwall cannot read. The error says what is wrong, and shows no part of the user or the password.

A server outside:

```sh
AUTHWALL_SMTP_URL='smtps://notes%40myapp.test:pass%23word@mail.myapp.test'
AUTHWALL_SMTP_FROM='Notes <noreply@myapp.test>'
```

A relay in the same compose file, with no port published, so only the services of the file reach it:

```yaml
services:
  authwall:
    image: vbarbarosh/authwall
    environment:
      AUTHWALL_SMTP_URL: smtp://mail:25?tls=off
      AUTHWALL_SMTP_FROM: Notes <noreply@myapp.test>
  mail:
    image: my-mail-relay
```

### The certificate of the server

It is checked, and no setting turns the check off: it must be in date, name the host of the address, and come from an authority Node.js trusts. For a server with a certificate of your own authority, give Node.js that authority's certificate, a PEM file, in its own variable:

```yaml
    environment:
      NODE_EXTRA_CA_CERTS: /etc/ssl/company-ca.pem
    volumes:
      - ./company-ca.pem:/etc/ssl/company-ca.pem:ro
```

Node.js then trusts that authority besides its own ones, on every connection Authwall opens.

### The check at the start

At the start and once a day, as with [every mailer](#authwall_mailer), Authwall connects, begins TLS, signs in and says goodbye. No mail is sent, and so the check does not tell whether the server lets the mailbox send from `AUTHWALL_SMTP_FROM`: the first mail does. A new address stops the start when

- the server refuses the user and the password;
- it offers no STARTTLS, or `smtps://` names a port that does not begin with TLS;
- its certificate does not hold.

The error names the variable and what the server said: `No mail leaves: the mail server refuses the user and the password in AUTHWALL_SMTP_URL: 535 5.7.8 Authentication failed`.

A server that is down, or puts the sign-in off for later, is the line `[mail_key_unanswered]` in the log, and the start goes on. A server that waits for TLS on an address with `smtp://` looks the same, for both sides wait for the other's first word: port 465 goes with `smtps://`.

### What the database keeps of the address

Of the address that worked, a hash and never the address. The password in it may be one a person made up, and whoever holds a copy of the database could try guess after guess against a plain hash. This one is an HMAC-SHA256 whose key is derived from the [root secret](#authwall_secret), which the database does not hold: without that secret no guess can be tried. A copy of the whole data folder holds both where the secret is in `data/secret.key`; set `AUTHWALL_SECRET` to keep them apart.

### Sending

Authwall keeps up to three connections to the server, uses them again, and closes one that nobody needed for 30 seconds. A mail that has not left in 30 seconds has failed.

A mail that does not leave is an error, `Email delivery failed:` and what the server said, in the log and in [Sentry](#sentry). The user and the password are `***` in it, even where the server repeats them; the host and the port may stand.

## AUTHWALL_FLOWS

Selects which sign-in flows Authwall offers.
This is the last step of configuration: every other variable (mailer, OAuth credentials, password options, magic-link mode) is resolved first, and `AUTHWALL_FLOWS` then chooses among the flows those prior settings made available.

- Type: `auto` or comma-separated list of flow names
- Values: `auto`, or any combination of `username`, `email`, `magic_link`, `magic_code`, `magic_link_and_code`, `google`, `github`, `microsoft`, `facebook`, `twitter`, `discord`
- Default: `auto`

How each value behaves:

- `auto` — every flow whose prerequisites are already in place is enabled, with one exception: once an OAuth provider is configured, the password and magic-link flows are off ([`auto` mode](sign-in-flows.md#auto-mode)). Configure flows via their own env vars, and they show up automatically.
- comma-separated list — only the listed flows are enabled, and each one must already be fully configured.

The `magic_link_and_code` value is shorthand for both `magic_link` and `magic_code` together.

> [!WARNING]
> When an explicit list names a flow that is missing its prerequisites, Authwall refuses to start.

Example — only password sign-in by username and Google:

```sh
AUTHWALL_FLOWS=username,google
```

## AUTHWALL_SIGN_UP

Controls public account registration, independently of the enabled sign-in
flows. Operator provisioning through `AUTHWALL_SEED` is always allowed.

```sh
AUTHWALL_SIGN_UP=false
```

- Default: `true`. An unset or empty value uses the default.
- Disabled values: `no`, `off`, `false`, `0`, `n`.
- Enabled values: `yes`, `on`, `true`, `1`, `y`.
- Values are case-insensitive; surrounding whitespace is ignored. Any other
  value, including `enabled`, `disabled`, or whitespace alone, is a startup error.

When disabled, password signup, first-time OAuth login, and magic-link/code
account creation are refused. This includes OAuth callbacks and magic links or
codes issued before signup was disabled. Magic-link requests for addresses
that cannot sign in receive the usual response without sending an email.

Magic-code requests perform bcrypt hashing even during the resend cooldown.
Repeating a request sends no extra email, leaves the original code as it was,
and does not extend the cooldown. With signup disabled,
account eligibility and email delivery are handled after the response to avoid
exposing addresses through account checks or mail latency: delivery failures
are logged, and the browser still sees the usual notice. With signup enabled,
every allowed address gets its email, and a delivery failure is shown as an
error, as before. Fresh and repeated requests show the same "Check your email"
notice: asking again within a minute sends nothing new, and a code works only
in a browser that asked for it: a browser that asks within the minute of the
email, the same or another, is given that email's code, with tries of its
own. A request whose email failed to send is not counted: asked
again, at once, it is sent.

The sign-in page hides the signup link and says nothing of registration. Opening
`/auth/sign-up` shows sign-in instead. Existing users can still sign in, verify
their email, reset passwords, and connect providers. An OAuth account must
already be linked to sign in; a matching email alone does not link accounts.

Use `AUTHWALL_SEED` to provision users while public signup is closed. For example,
start with two username/password users and refuse public registration:

```sh
AUTHWALL_FLOWS=username
AUTHWALL_SIGN_UP=false
AUTHWALL_SEED='alice:replace-alice-password;bob:replace-bob-password'
```

On startup, both users are created if missing and can sign in. Restarting does
not duplicate them. Existing accounts remain available; this setting closes
registration rather than restricting sign-in to the seed list.

Restart Authwall after changing this environment variable, and use the same
setting on every instance.

## AUTHWALL_MAGIC_LINK

Controls whether magic-link sign-in is enabled and which channel users get.

- Type: enum
- Values: `auto`, `off`, `disabled`, `link`, `code`, `link_and_code`
- Default: `auto`

How each value behaves:

- `auto` — enabled when a mailer is configured, otherwise disabled. The default channel is `link_and_code`.
- `off` / `disabled` — magic-link sign-in is disabled.
- `link` — emails contain only a clickable link. No code is issued, and a posted code is refused.
- `code` — emails contain only a one-time code that the user types into a browser that asked for it. The link is refused.
- `link_and_code` — emails contain both.

An email sent before a restart with another value works only as the new
value allows. After `link` became `code`, its link reads "Sign-in by link
is disabled", and a code typed for it "Invalid or expired code"; after
`code` became `link`, its code reads "Sign-in by code is disabled". Asked
again a minute after that email, Authwall sends one of the new kind.

Any value outside the list above stops the start, naming the variable and the values it takes.

> [!WARNING]
> If the value is one of `link`, `code`, or `link_and_code` but no mailer is configured, Authwall refuses to start.

The magic-code retry limit is not exposed as an environment variable and is tuned in `config/settings.yaml` under `flows.magic_link`: `max_attempts` (default `5`) — the number of code guesses allowed per issued code before it is rejected. Across codes, an address gets 10 wrong codes per hour ([security](security.md#rate-limiting)).

Example:

```sh
AUTHWALL_MAGIC_LINK=code
```

<a id="authwall_google_client_id"></a>
<a id="authwall_google_client_secret"></a>
<a id="authwall_google_redirect_url"></a>

## Google OAuth

Configures sign-in with Google.
All three variables are required together; the flow is enabled only when all of them are set.

- `AUTHWALL_GOOGLE_CLIENT_ID` — OAuth 2.0 client identifier issued by Google.
- `AUTHWALL_GOOGLE_CLIENT_SECRET` — OAuth 2.0 client secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_GOOGLE_REDIRECT_URL` — Callback URL Google redirects to after the user authorizes Authwall. It must match an Authorized Redirect URI registered on the OAuth client in Google Cloud Console; otherwise Google rejects the request. Authwall handles the callback at `/auth/google/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/google/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=google` is requested explicitly without all three, Authwall refuses to start.

Obtain values from Google Cloud Console → APIs & Services → Credentials.

Example:

```sh
AUTHWALL_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
AUTHWALL_GOOGLE_CLIENT_SECRET=GOCSPX-...
AUTHWALL_GOOGLE_REDIRECT_URL=https://myapp.test/auth/google/callback
```

<a id="authwall_github_client_id"></a>
<a id="authwall_github_client_secret"></a>
<a id="authwall_github_redirect_url"></a>

## GitHub OAuth

Configures sign-in with GitHub.
All three variables are required together; the flow is enabled only when all of them are set.

- `AUTHWALL_GITHUB_CLIENT_ID` — OAuth client identifier issued by GitHub.
- `AUTHWALL_GITHUB_CLIENT_SECRET` — OAuth client secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_GITHUB_REDIRECT_URL` — Callback URL GitHub redirects to after the user authorizes Authwall. It must match the Authorization callback URL registered on the OAuth App in GitHub; otherwise GitHub rejects the request. Authwall handles the callback at `/auth/github/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/github/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=github` is requested explicitly without all three, Authwall refuses to start.

Obtain values from GitHub → Settings → Developer settings → OAuth Apps.

Example:

```sh
AUTHWALL_GITHUB_CLIENT_ID=Iv1.abcdef1234567890
AUTHWALL_GITHUB_CLIENT_SECRET=ghs_...
AUTHWALL_GITHUB_REDIRECT_URL=https://myapp.test/auth/github/callback
```

<a id="authwall_facebook_client_id"></a>
<a id="authwall_facebook_client_secret"></a>
<a id="authwall_facebook_redirect_url"></a>

## Facebook OAuth

Configures sign-in with Facebook.
All three variables are required together; the flow is enabled only when all of them are set.

- `AUTHWALL_FACEBOOK_CLIENT_ID` — App ID issued by Meta.
- `AUTHWALL_FACEBOOK_CLIENT_SECRET` — App Secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_FACEBOOK_REDIRECT_URL` — Callback URL Facebook redirects to after the user authorizes Authwall. It must match a Valid OAuth Redirect URI configured on the app in Meta for Developers; otherwise Facebook rejects the request. Authwall handles the callback at `/auth/facebook/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/facebook/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=facebook` is requested explicitly without all three, Authwall refuses to start.

Obtain values from Meta for Developers → My Apps → your app → Facebook Login → Settings.

Example:

```sh
AUTHWALL_FACEBOOK_CLIENT_ID=1234567890123456
AUTHWALL_FACEBOOK_CLIENT_SECRET=...
AUTHWALL_FACEBOOK_REDIRECT_URL=https://myapp.test/auth/facebook/callback
```

<a id="authwall_microsoft_client_id"></a>
<a id="authwall_microsoft_client_secret"></a>
<a id="authwall_microsoft_redirect_url"></a>

## Microsoft OAuth

Configures sign-in with Microsoft.
All three variables are required together; the flow is enabled only when all of them are set.

- `AUTHWALL_MICROSOFT_CLIENT_ID` — Application (client) ID from the app registration.
- `AUTHWALL_MICROSOFT_CLIENT_SECRET` — Client secret value. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_MICROSOFT_REDIRECT_URL` — Callback URL Microsoft redirects to after the user authorizes Authwall. It must match a Redirect URI registered on the app registration in Microsoft Entra; otherwise Microsoft rejects the request. Authwall handles the callback at `/auth/microsoft/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/microsoft/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=microsoft` is requested explicitly without all three, Authwall refuses to start.

Obtain values from Microsoft Entra admin center → Identity → Applications → App registrations.

Example:

```sh
AUTHWALL_MICROSOFT_CLIENT_ID=00000000-0000-0000-0000-000000000000
AUTHWALL_MICROSOFT_CLIENT_SECRET=...
AUTHWALL_MICROSOFT_REDIRECT_URL=https://myapp.test/auth/microsoft/callback
```

<a id="authwall_twitter_client_id"></a>
<a id="authwall_twitter_client_secret"></a>
<a id="authwall_twitter_redirect_url"></a>

## X OAuth

Configures sign-in with X (formerly Twitter).
All three variables are required together; the flow is enabled only when all of them are set.

The variables keep their `TWITTER` names for compatibility, even though the product is now called X.

- `AUTHWALL_TWITTER_CLIENT_ID` — OAuth 2.0 Client ID from the X app.
- `AUTHWALL_TWITTER_CLIENT_SECRET` — OAuth 2.0 Client Secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_TWITTER_REDIRECT_URL` — Callback URL X redirects to after the user authorizes Authwall. It must match a Callback URI registered on the OAuth 2.0 client in the X Developer Portal; otherwise X rejects the request. Authwall handles the callback at `/auth/twitter/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/twitter/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=twitter` is requested explicitly without all three, Authwall refuses to start.

Obtain values from X Developer Portal → Projects & Apps → your app → User authentication settings.

Example:

```sh
AUTHWALL_TWITTER_CLIENT_ID=...
AUTHWALL_TWITTER_CLIENT_SECRET=...
AUTHWALL_TWITTER_REDIRECT_URL=https://myapp.test/auth/twitter/callback
```

<a id="authwall_discord_client_id"></a>
<a id="authwall_discord_client_secret"></a>
<a id="authwall_discord_redirect_url"></a>

## Discord OAuth

Configures sign-in with Discord.
All three variables are required together; the flow is enabled only when all of them are set.

- `AUTHWALL_DISCORD_CLIENT_ID` — Application's Client ID.
- `AUTHWALL_DISCORD_CLIENT_SECRET` — Application's Client Secret. Treat it as a secret: do not commit it or expose it to clients.
- `AUTHWALL_DISCORD_REDIRECT_URL` — Callback URL Discord redirects to after the user authorizes Authwall. It must match a Redirect registered on the application in the Discord Developer Portal; otherwise Discord rejects the request. Authwall handles the callback at `/auth/discord/callback`, so this is normally `<AUTHWALL_PUBLIC_URL>/auth/discord/callback`.

If only some of the three are set, Authwall refuses to start and names the missing ones.
A redirect URL that is not an `http://` or `https://` URL, or that holds a user or a password, stops the start too, naming it.

> [!WARNING]
> If `AUTHWALL_FLOWS=discord` is requested explicitly without all three, Authwall refuses to start.

Obtain values from Discord Developer Portal → Applications → your application → OAuth2.

Example:

```sh
AUTHWALL_DISCORD_CLIENT_ID=1234567890123456789
AUTHWALL_DISCORD_CLIENT_SECRET=...
AUTHWALL_DISCORD_REDIRECT_URL=https://myapp.test/auth/discord/callback
```
