# authwall-proxy-nginx

Several domains behind a single Authwall. Authwall authenticates every request,
then forwards it to an nginx reverse proxy that routes each domain to its own
app.

```
client → authwall → nginx → { apps, notes, echo }
```

```mermaid
flowchart LR
    client --> authwall --> nginx
    nginx --> apps
    nginx --> notes
    nginx --> echo
```

Authwall always has exactly one upstream. Here that upstream is the nginx
router, and `AUTHWALL_UPSTREAM_MODE=proxy` makes Authwall preserve the client's
original `Host` header so nginx can tell the domains apart.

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
preserved the `Host` and nginx routed on it.

## How it works

- `authwall` is the only published service (port 3000); all three domains
  resolve to it.
- `AUTHWALL_UPSTREAM_MODE=proxy` tells Authwall to keep the client's original
  `Host` header when forwarding to its single upstream, `http://nginx`.
- `nginx.conf` is the router: a `map` turns the request `Host` into the
  matching upstream, and a single `server` block proxies to it — or returns
  `404` for an unknown domain. It is the whole nginx config, mounted over
  `/etc/nginx/nginx.conf`.
- `AUTHWALL_COOKIE_DOMAIN=mydomain.test` shares the session across the
  subdomains, so users sign in once.
- The apps get the scheme, host and port Authwall saw, in
  `X-Forwarded-Proto`, `-Host` and `-Port`, and the client's address first
  in `X-Forwarded-For`: nginx passes them on, its own view being of
  Authwall's plain-http connection.
- With `AUTHWALL_WEBSOCKETS=true` a WebSocket goes through to the app:
  Authwall checks the session, or the token, and nginx carries the upgrade
  on. A browser's socket is taken from a page of `AUTHWALL_PUBLIC_URL`'s
  origin, or from a page of the domain it is asked of, as `notes`'s page
  for a socket of `notes`; a page of one domain is refused a socket of
  another. A client with a personal access token reaches any of the
  domains.
  nginx closes a socket silent for a minute (`proxy_read_timeout`): an app
  that keeps one open sends a ping more often.

## What to change for your app

- Replace the `apps` / `notes` / `echo` services with your own apps.
- Edit the `map $host $upstream` entries in `nginx.conf` to match your domains.
- For production, give the domains real DNS records, and terminate TLS at a
  load balancer in front of Authwall; set `AUTHWALL_PUBLIC_URL` to the
  `https://` address, and `AUTHWALL_TRUST_PROXY=hops/1` so Authwall takes the
  client's address from that load balancer, and from nothing else.
