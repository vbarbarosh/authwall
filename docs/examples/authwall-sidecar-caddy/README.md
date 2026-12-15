# authwall-sidecar-caddy

Several domains behind Caddy, with Authwall as a sidecar auth checker. Caddy
serves each domain's app directly and consults Authwall only for an auth
decision, using Caddy's `forward_auth` directive. Authwall is **not** in the
data path.

```
client → caddy → { apps, notes, echo }
            ↑ auth check
         authwall
```

```mermaid
flowchart LR
    client --> caddy
    caddy --> apps
    caddy --> notes
    caddy --> echo
    caddy -.auth check.-> authwall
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
`X-Auth-User` header Caddy attached from Authwall's auth decision.

## How it works

`Caddyfile` is mounted over `/etc/caddy/Caddyfile`. A `(gate)` snippet holds the
shared logic, and each domain is a site block that imports it with its own
backend app:

- **`/auth/*`** is proxied to Authwall — its sign-in UI, OAuth callbacks, and
  the `/auth/sidecar` endpoint.
- **everything else** is the protected app. `forward_auth` makes a subrequest
  to Authwall's `/auth/sidecar`; on **200** Caddy copies `X-Auth-User` and
  proxies to the app; on **401** it redirects the browser to the sign-in page,
  on **403** to confirm the email first, the address Authwall names in
  `X-Auth-Redirect`: the page asked is in it, its query too, so the user
  comes back.
- **a CORS preflight**, the question a page asks with no cookies before it
  sends JSON to another domain, Caddy answers itself: yes to a page under
  `mydomain.test`, which shares the sign-in. Neither Authwall nor the app
  sees it; the app answers the request that follows with its own CORS
  headers.
- **a WebSocket**, or another upgrade, does not go through: Caddy takes
  `Upgrade` off and the app gets a plain request; a `CONNECT`, the form a
  socket takes over HTTP/2 and HTTP/3, gets **403**. Authwall decides on
  the first request alone and is not in the connection's path: nothing
  here would check the page's `Origin`, an open socket would outlive a
  sign-out, and after an upgrade to `h2c` the app would read whatever the
  client sends next. Authwall's built-in proxy checks a socket and ends
  it (`AUTHWALL_WEBSOCKETS`): an app with sockets goes behind that one.

`AUTHWALL_COOKIE_DOMAIN=mydomain.test` scopes the session cookie to every
`*.mydomain.test` domain, so one sign-in covers all of them.

## Security notes

- `X-Auth-User` is taken from the auth subrequest's trusted response — the app
  can rely on it. Every other `X-Auth-…` header a client sends is dropped
  before the app, and so is its `Connection`: a header a client names
  there is taken off the request to the app by Caddy, `X-Auth-User` too.
- The headers an app reads to decide again the client's address, the host
  or the path are dropped too, by the names Authwall's built-in proxy
  drops: `Forwarded`, `X-Real-IP`, `X-Original-URL`, `X-Client-IP` and the
  like, and every `X-Forwarded-…` a client sends, by its prefix, as the
  built-in proxy does. Caddy sets `X-Forwarded-For`, `X-Forwarded-Proto`
  and `X-Forwarded-Host` itself.
- `forward_auth` sends the request path in `X-Forwarded-Uri`, over any copy a
  client sent. A client's own `X-Original-URI` still passes through, so
  Authwall protects a request whose two headers name different paths.
- The apps' answers go to the browser as the apps wrote them, never
  through Authwall: an app must never set a cookie named `authwall.sid`,
  which would replace the user's session on every domain it covers.
- The apps are reachable only through Caddy — do not publish the `apps` /
  `notes` / `echo` services directly, or requests would bypass the auth check.

## What to change for your app

- Replace the `apps` / `notes` / `echo` services with your own apps.
- Add or edit the per-domain site blocks in the `Caddyfile` to match your
  domains, and name your cookie domain in the `@shares_sign_in` matcher.
- The `/auth/` path prefix is reserved for Authwall on every domain — if an app
  has its own routes under `/auth/`, route them more specifically.
- For HTTPS, give the domains real names and drop the `http://` prefix — Caddy
  then obtains certificates automatically; set `AUTHWALL_PUBLIC_URL` to match.
