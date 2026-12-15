# authwall-proxy-caddy

Several domains behind a single Authwall. Authwall authenticates every request,
then forwards it to a Caddy reverse proxy that routes each domain to its own
app.

```
client → authwall → caddy → { apps, notes, echo }
```

```mermaid
flowchart LR
    client --> authwall --> caddy
    caddy --> apps
    caddy --> notes
    caddy --> echo
```

Authwall always has exactly one upstream. Here that upstream is the Caddy
router, and `AUTHWALL_UPSTREAM_MODE=proxy` makes Authwall preserve the client's
original `Host` header so Caddy can tell the domains apart.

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

Open any of the three domains on port 3000:

- <http://apps.mydomain.test:3000>
- <http://notes.mydomain.test:3000>
- <http://echo.mydomain.test:3000>

Choose **Sign up** on any one of them and create an account. Because the
session cookie is scoped to `mydomain.test` (`AUTHWALL_COOKIE_DOMAIN`), that one
sign-in is valid across all three domains.

Each app is a `jmalloc/echo-server` that echoes the request back. The echoed
`Host` header shows which domain reached which app — proof that Authwall
preserved the `Host` and Caddy routed on it.

## How it works

- `authwall` is the only published service (port 3000); all three domains
  resolve to it.
- `AUTHWALL_UPSTREAM_MODE=proxy` tells Authwall to keep the client's original
  `Host` header when forwarding to its single upstream, `http://caddy`.
- The `Caddyfile` listens on plain HTTP and uses a `host` matcher per domain,
  routing each to its app (`apps`, `notes`, `echo`).
- `AUTHWALL_COOKIE_DOMAIN=mydomain.test` shares the session across the
  subdomains, so users sign in once.
- Caddy trusts Authwall, the one that reaches it (`trusted_proxies`): the
  apps get the scheme, host and port Authwall saw, in `X-Forwarded-Proto`,
  `-Host` and `-Port`, and the client's address first in `X-Forwarded-For`.
  Caddy would put its own view of Authwall's plain-http connection there.

## What to change for your app

- Replace the `apps` / `notes` / `echo` services with your own apps.
- Edit the `host` matchers and `reverse_proxy` targets in the `Caddyfile` to
  match your domains.
- For production, give the domains real DNS records, and terminate TLS at a
  load balancer in front of Authwall; set `AUTHWALL_PUBLIC_URL` to the
  `https://` address, and `AUTHWALL_TRUST_PROXY=hops/1` so Authwall takes the
  client's address from that load balancer, and from nothing else.
