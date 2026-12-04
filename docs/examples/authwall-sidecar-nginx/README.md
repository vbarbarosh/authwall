# authwall-sidecar-nginx

Several domains behind nginx, with Authwall as a sidecar auth checker. nginx
serves each domain's app directly and consults Authwall only for an auth
decision, using nginx's `auth_request` module. Authwall is **not** in the data
path.

```
client → nginx → { apps, notes, echo }
            ↑ auth check
         authwall
```

```mermaid
flowchart LR
    client --> nginx
    nginx --> apps
    nginx --> notes
    nginx --> echo
    nginx -.auth check.-> authwall
```

Use this topology when you want Authwall out of the request path — for
performance or isolation — and only need it to answer "is this user signed
in?" on each request.

## Set up local hostnames

The example uses three domains, so add them to your hosts file — `/etc/hosts`
on Linux/macOS, `C:\Windows\System32\drivers\etc\hosts` on Windows:

```
127.0.0.1 apps.mydomain.test
127.0.0.1 notes.mydomain.test
127.0.0.1 echo.mydomain.test
```

## Run it

```sh
mkdir -p data && sudo chown 1000:1000 data
docker compose up
```

Then open any of the three domains on port 3000:

- <http://apps.mydomain.test:3000>
- <http://notes.mydomain.test:3000>
- <http://echo.mydomain.test:3000>

You are redirected to Authwall's sign-in page, served under `/auth` on the same
domain; sign up, and you are sent back to the app you started from. Because the
session cookie is scoped to `mydomain.test` (`AUTHWALL_COOKIE_DOMAIN`), that one
sign-in is valid across all three domains. Each `echo-server` response shows the
`X-Auth-User` header nginx attached from Authwall's auth decision.

## How it works

`nginx.conf` is the whole nginx config, mounted over `/etc/nginx/nginx.conf`.
A single `*.mydomain.test` server serves two things:

- **`/auth/…`** is proxied to Authwall — its sign-in UI, OAuth callbacks, and
  the `/auth/sidecar` endpoint.
- **everything else** is the protected app. For each request nginx makes an
  internal `auth_request` to `/auth/sidecar`; on **200** it copies `X-Auth-User`
  and proxies to the app picked from the request `Host` by a `map`; on **401**
  it redirects the browser to the sign-in page, on **403** to confirm the
  email first, the address Authwall names in `X-Auth-Redirect`: the page
  asked is in it, its query too, so the user comes back. Authwall's own
  refusals reach the client as they are: **429** with its `Retry-After`
  after too many wrong tokens, **400** and **431**.
- **a CORS preflight**, the question a page asks with no cookies before it
  sends JSON to another domain, nginx answers itself: yes to a page under
  `mydomain.test`, which shares the sign-in. Neither Authwall nor the app
  sees it; the app answers the request that follows with its own CORS
  headers.

`AUTHWALL_COOKIE_DOMAIN=mydomain.test` scopes the session cookie to every
`*.mydomain.test` domain, so one sign-in covers all of them.

## Security notes

- `X-Auth-User` is set by nginx from the auth subrequest's response, which
  overrides any value a client tried to send. The app can trust it.
- The auth subrequest sends the request path in `X-Original-URI`, over any
  copy a client sent. A client's own `X-Forwarded-Uri` still passes through,
  so Authwall protects a request whose two headers name different paths.
- The apps' answers go to the browser as the apps wrote them, never
  through Authwall: an app must never set a cookie named `authwall.sid`,
  which would replace the user's session on every domain it covers.
- The apps are reachable only through nginx — do not publish the `apps` /
  `notes` / `echo` services directly, or requests would bypass the auth check.

## What to change for your app

- Replace the `apps` / `notes` / `echo` services with your own apps.
- Edit the `map $host $upstream` entries in `nginx.conf` to match your domains,
  and the `$cors_origin_shares_sign_in` map to name your cookie domain.
- The `/auth/` path prefix is reserved for Authwall on every domain — if an app
  has its own routes under `/auth/`, route them more specifically.
- For HTTPS, terminate TLS in front of nginx and set `AUTHWALL_PUBLIC_URL`
  accordingly.
