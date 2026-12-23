# Recipes

Runnable setups, ordered from the smallest possible start to a deliberate
deployment with API tokens and WebSockets. Every command works as-is — swap
the example values for your own. For what each variable does, see the
[configuration reference](config.md).

## Just run it (one line)

```sh
docker run --rm -p 3000:3000 -e AUTHWALL_TRUST_PROXY=none vbarbarosh/authwall
```

Open <http://localhost:3000>, choose **Sign up**, and create the first
account.

- sign-in: **username + password**, open registration
- storage: **SQLite inside the container** — discarded on stop (`--rm`)
- upstream: **none yet** — after sign-in, proxying fails until
  `AUTHWALL_UPSTREAM_URL` points at a real app (next recipe)
- client address: **the connection's own** — with no proxy in front,
  `AUTHWALL_TRUST_PROXY=none` never takes it from `X-Forwarded-For`

## Protect an app and keep its data

The first real setup: point Authwall at your app and mount a volume so users,
sessions, and the generated secret survive restarts.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 3000:3000 \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- every request not under `/auth` is proxied to the upstream; authenticated
  requests carry [`X-Auth-User`](security.md#the-x-auth-user-trust-boundary)
- `./data/authwall` holds the SQLite database, the profile photos and
  `secret.key` — keep it, or every restart signs everyone out
  (see [Secret management](overview.md#secret-management))
- the upstream must be reachable **only** through Authwall, or the header can
  be forged
- clients reach Authwall itself, with no proxy in front, so
  [`AUTHWALL_TRUST_PROXY=none`](config.md#authwall_trust_proxy) takes each
  client's address from its connection, never from an `X-Forwarded-For` it
  sends; behind one proxy, leave it out for the default `hops/1`

## Bootstrap an admin user

[`AUTHWALL_SEED`](config.md#authwall_seed) creates users at startup, so an
instance comes up with a known account instead of relying on whoever signs up
first. The first line makes a password for it and keeps the seed in `seed.env`:

```sh
test -e seed.env || echo "AUTHWALL_SEED=admin:$(openssl rand -hex 16):admin@myapp.test" > seed.env
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 3000:3000 \
    --env-file seed.env \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- the `admin` user exists on first boot; sign in with `admin` and the
  password in `seed.env`, and change it from the profile
- already-existing users are left alone, so the variable is safe to keep set
  across restarts

## Only the users you name

A fixed set of people and nobody else: the seed makes their accounts, and
[`AUTHWALL_SIGN_UP=off`](config.md#authwall_sign_up) lets no one make
another. No mail service needed.

```sh
test -e seed.env || echo "AUTHWALL_SEED=alice:$(openssl rand -hex 16);bob:$(openssl rand -hex 16);carol:$(openssl rand -hex 16)" > seed.env
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 3000:3000 \
    --env-file seed.env \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_SIGN_UP=off \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- the sign-in page has no **Create one** link and says nothing of
  registration; a sign-up sent anyway is refused, and no account is made
- alice, bob and carol sign in with their usernames and the passwords in
  `seed.env`, and change them from the profile
- to add someone, add them to `seed.env`, then `docker rm -f authwall` and
  the last command again: a container keeps the seed it was made with; the
  accounts already there are left as they are
- taking a name out of the seed leaves its account, which still signs in:
  the person removes it from the profile, or you do:
  `docker exec authwall bin/account-remove carol` names the account and
  prints the command that removes it
  ([CLI tools](cli.md#binaccount-remove))
- a forgotten password: `docker exec -it authwall bin/password-set bob`
  asks for a new one and signs bob out everywhere
  ([CLI tools](cli.md#binpassword-set)); another one in the seed changes
  nothing for an account already there

### From a file of users

A longer list, or no passwords in plain text:
[`AUTHWALL_SEED_FILE`](config.md#authwall_seed_file) reads the users from a
CSV file, each password kept as its bcrypt hash. `./data/authwall/users.csv`:

```
username,emails,display_name,password_hash
alice,alice@myapp.test,Alice,<alice's hash>
bob,bob@myapp.test,Bob,<bob's hash>
```

A hash is what `docker run --rm -it vbarbarosh/authwall bin/password-hash`
prints, the password typed twice at its prompt. The file as it stands above
stops the start.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 3000:3000 \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_SEED_FILE=/app/data/users.csv \
    -e AUTHWALL_SIGN_UP=off \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- the first line names the columns; one missing, one unknown or a plain
  `password` column stops startup, and the log says why
- the rest is as above: no sign-up; to add someone, add a line and restart

## Sign in by email, no passwords

People type their address and get a one-time link and code by email: no
passwords to choose, forget or leak. Needs a mail service:
[Resend](config.md#authwall_resend_key) here, or one of the
[others](config.md#authwall_mailer), [a mail server of your
own](config.md#smtp) among them.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 127.0.0.1:3000:3000 \
    -e AUTHWALL_PUBLIC_URL=https://myapp.test \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_RESEND_KEY=re_xxx \
    -e AUTHWALL_RESEND_FROM='Authwall <noreply@myapp.test>' \
    -e AUTHWALL_FLOWS=magic_link_and_code \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- the sign-in page offers only **Send me a magic link**; the email carries a
  link and a 6-digit code, and the code works only in a browser that asked
- [`AUTHWALL_FLOWS`](config.md#authwall_flows) keeps passwords out: with a
  mail service and the default `auto`, the password form and **Create one**
  would be offered too
- an address signing in for the first time gets its account; to let in only
  your team, add `AUTHWALL_ALLOWED_DOMAINS=myapp.test`
  ([access rules](config.md#access-rules))
- the link in the email points at `AUTHWALL_PUBLIC_URL`: set it to the
  address people open
- the `https://` address needs an HTTPS proxy in front, on this host; the
  port is published on `127.0.0.1`, for that proxy alone, and the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) takes each
  client's address from it

## Team sign-in with Google

Everyone at one domain signs in with their Google account; nobody else gets
in. Needs a [Google OAuth client](oauth-providers.md#google) with
`https://myapp.test/auth/google/callback` as an authorized redirect URI.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 127.0.0.1:3000:3000 \
    -e AUTHWALL_PUBLIC_URL=https://myapp.test \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com \
    -e AUTHWALL_GOOGLE_CLIENT_SECRET=GOCSPX_xxx \
    -e AUTHWALL_GOOGLE_REDIRECT_URL=https://myapp.test/auth/google/callback \
    -e AUTHWALL_ALLOWED_DOMAINS=myapp.test \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- only Google is offered — in `auto` mode, configuring an OAuth provider
  [turns the password flows off](sign-in-flows.md#auto-mode)
- the [access rules](config.md#access-rules) admit only verified
  `@myapp.test` Google accounts; everyone else is rejected
- ban a single address on top of the domain rule with
  `AUTHWALL_DENIED_EMAILS=fired@myapp.test`
- a Google account deleted and made again has a new id, and its sign-in is
  refused until you [let the person in](cli.md#letting-a-person-in)
- the `https://` address needs an HTTPS proxy in front, on this host; the
  port is published on `127.0.0.1`, for that proxy alone, and the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) takes each
  client's address from it

## A few Google accounts only

Named people sign in with their Google accounts; any other account is turned
away, even one at the same domain. Needs the same
[Google OAuth client](oauth-providers.md#google) as above.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 127.0.0.1:3000:3000 \
    -e AUTHWALL_PUBLIC_URL=https://myapp.test \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com \
    -e AUTHWALL_GOOGLE_CLIENT_SECRET=GOCSPX_xxx \
    -e AUTHWALL_GOOGLE_REDIRECT_URL=https://myapp.test/auth/google/callback \
    -e AUTHWALL_ALLOWED_EMAILS=alice@myapp.test,bob@myapp.test,carol@myapp.test \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- the sign-in page shows only **Continue with Google**: no password form, no
  sign-up form; a listed address gets its account at its first sign-in
- any address not in the list is refused, a Google account that signed in
  before the list was set too
- to add or remove someone, edit the list and restart; a removed address is
  refused at its next request ([access rules](config.md#access-rules))
- the `https://` address needs an HTTPS proxy in front, on this host; the
  port is published on `127.0.0.1`, for that proxy alone, and the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) takes each
  client's address from it

## Team sign-in with Microsoft

Everyone at one company signs in with their Microsoft work account; nobody
else gets in. Needs a [Microsoft Entra app registration](oauth-providers.md#microsoft)
with `https://myapp.test/auth/microsoft/callback` as a redirect URI and the
optional claim `xms_edov` on its ID token.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 127.0.0.1:3000:3000 \
    -e AUTHWALL_PUBLIC_URL=https://myapp.test \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_MICROSOFT_CLIENT_ID=00000000-0000-0000-0000-000000000000 \
    -e AUTHWALL_MICROSOFT_CLIENT_SECRET=xxx \
    -e AUTHWALL_MICROSOFT_REDIRECT_URL=https://myapp.test/auth/microsoft/callback \
    -e AUTHWALL_ALLOWED_DOMAINS=myapp.test \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

- only **Continue with Microsoft** is offered: configuring an OAuth provider
  [turns the password flows off](sign-in-flows.md#auto-mode)
- an address counts only when Microsoft vouches that its domain belongs to the
  account's company (`xms_edov`); without that claim the account has no
  verified email, and the domain rule refuses it
- personal Microsoft accounts and other companies' accounts are refused; a
  `@myapp.test` account gets its own account at its first sign-in
- the `https://` address needs an HTTPS proxy in front, on this host; the
  port is published on `127.0.0.1`, for that proxy alone, and the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) takes each
  client's address from it

## API clients with personal access tokens

Browser sessions don't help a script or a CI job.
[`AUTHWALL_PERSONAL_ACCESS_TOKENS`](config.md#authwall_personal_access_tokens)
lets signed-in users mint bearer tokens from the profile page.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 3000:3000 \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_PERSONAL_ACCESS_TOKENS=true \
    -e AUTHWALL_TRUST_PROXY=none \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

An API client sends the token on every request and reaches the upstream as
its owner:

```sh
curl -H 'Authorization: Bearer awp_…' http://localhost:3000/api/things
curl -H 'Authorization: Bearer awp_…' http://localhost:3000/auth/status
```

- the raw token is shown once at creation; Authwall stores only a hash
- a token authenticates upstream requests and `/auth/status`, but
  [cannot manage the account](config.md#what-bearer-tokens-cannot-do) —
  no creating tokens, changing passwords, or deleting the account

## WebSockets behind Authwall

The deliberate setup: a real-time app whose browser or non-browser clients
hold WebSocket connections through Authwall.
[`AUTHWALL_WEBSOCKETS`](config.md#authwall_websockets) proxies upgrades.

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker run -d --name authwall -p 127.0.0.1:3000:3000 \
    -e AUTHWALL_PUBLIC_URL=https://myapp.test \
    -e AUTHWALL_UPSTREAM_URL=http://internal:8080 \
    -e AUTHWALL_WEBSOCKETS=true \
    -v ./data/authwall:/app/data \
    vbarbarosh/authwall
```

Browser clients authenticate with the signed session cookie from sign-in. The
browser attaches the cookie automatically, and Authwall checks that the
WebSocket `Origin` matches the configured public URL, or, under
[`AUTHWALL_COOKIE_DOMAIN`](config.md#authwall_cookie_domain), the host the
socket is asked of:

```js
const ws = new WebSocket('wss://myapp.test/realtime');
```

Non-browser clients can authenticate the upgrade with the `Authorization`
header on the handshake when personal access tokens are enabled:

```js
const ws = new WebSocket('wss://myapp.test/realtime', {
    headers: {Authorization: 'Bearer awp_…'},
});
```

- upgrades are accepted on any path not under `/auth/`; Authwall validates
  the session cookie or bearer token, strips client-supplied auth headers, and
  forwards the upgrade with the same trusted `X-Auth-User` header it sets on
  HTTP requests
- failed upgrade attempts share the
  [bearer-token rate limiter](security.md#rate-limiting) with HTTP requests
  when the upgrade uses a bearer token
- the `https://` address needs an HTTPS proxy in front, on this host; the
  port is published on `127.0.0.1`, for that proxy alone, and the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) takes each
  client's address from it

## With Docker Compose

`docker run` is fine for one container, but once Authwall has a database and an
app of its own to manage, a `docker-compose.yaml` keeps the whole stack in one
declarative file. Save any block below as `docker-compose.yaml` and run:

```sh
mkdir -p data/authwall && sudo chown 1000:1000 data/authwall
docker compose up
```

Each uses `jmalloc/echo-server` as a stand-in upstream so the `X-Auth-User`
header is visible in the echoed response — swap it for your own app. For the
reverse-proxy and sidecar topologies, see the runnable
[deployment examples](examples/).

### Protect an app

The Compose form of [keeping your data](#protect-an-app-and-keep-its-data):
Authwall, your app, and a volume so users, sessions, and the secret survive
`docker compose down`.

```yaml
services:

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://localhost:3000
      AUTHWALL_UPSTREAM_URL: http://app:8080
      AUTHWALL_TRUST_PROXY: none
    ports:
      - 3000:3000
    volumes:
      - ./data/authwall:/app/data
    depends_on:
      - app

  app:
    image: jmalloc/echo-server
    restart: unless-stopped
```

- Authwall reaches the upstream as `app:8080` over the Compose network; the app
  is never published, so it is reachable **only** through Authwall
- Authwall faces the clients itself here, with no proxy in front, so
  `AUTHWALL_TRUST_PROXY: none` keeps a client from naming its own address in
  `X-Forwarded-For`
- `./data/authwall` holds the SQLite database, the profile photos and
  `secret.key` — keep it across restarts
  (see [Secret management](overview.md#secret-management))

### HTTPS with Caddy in front

Caddy answers on `https://myapp.test`, gets the certificate by itself, and
hands every request to Authwall. Needs the domain's DNS pointing at this host,
and ports 80 and 443 open. Save this `Caddyfile` next to `docker-compose.yaml`:

```
myapp.test {
    reverse_proxy authwall:3000
}
```

```yaml
services:

  caddy:
    image: caddy:alpine
    restart: unless-stopped
    ports:
      - 80:80
      - 443:443
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./data/caddy:/data
    depends_on:
      - authwall

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: https://myapp.test
      AUTHWALL_UPSTREAM_URL: http://app:8080
      AUTHWALL_TRUST_PROXY: hops/1
    volumes:
      - ./data/authwall:/app/data
    depends_on:
      - app

  app:
    image: jmalloc/echo-server
    restart: unless-stopped
```

- only Caddy publishes ports: Authwall and the app are reached through it alone
- with an `https://` public URL the session cookie is `Secure`, so the browser
  never sends it over plain HTTP; Caddy sends `http://` on to `https://`
- `./data/caddy` keeps the certificate; without it every restart asks for a
  new one, and Let's Encrypt limits how often
- Caddy is the one proxy in front, named by
  [`AUTHWALL_TRUST_PROXY: hops/1`](config.md#authwall_trust_proxy), so the
  limits and the audit log see each client's own address
- to try it on your own machine first, write `localhost` for `myapp.test` in
  both files: Caddy makes a certificate of its own, which the browser asks you
  to trust

### Back it with PostgreSQL

SQLite is fine for a single instance; point [`AUTHWALL_DB`](config.md#authwall_db)
at a real database when you want managed backups or
[more than one Authwall replica](#two-copies-one-database). Authwall waits for the database, then applies its migrations on first
boot — no manual migration step.

```yaml
services:

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://localhost:3000
      AUTHWALL_UPSTREAM_URL: http://app:8080
      AUTHWALL_DB: postgres://authwall:${DB_PASSWORD:?put DB_PASSWORD=<a password> in .env, as docs/getting-started.md says}@postgres/authwall
      AUTHWALL_TRUST_PROXY: none
    ports:
      - 3000:3000
    volumes:
      - ./data/authwall:/app/data
    networks:
      - default
      - db
    depends_on:
      - postgres
      - app

  postgres:
    image: postgres:17
    restart: unless-stopped
    environment:
      POSTGRES_DB: authwall
      POSTGRES_USER: authwall
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - ./data/postgres:/var/lib/postgresql/data
    networks:
      - db

  app:
    image: jmalloc/echo-server
    restart: unless-stopped

networks:
  default: {}
  db:
    internal: true
```

- users and sessions now live in Postgres; `./data/authwall` still holds
  `secret.key` and the profile photos, so keep it too — losing it signs
  everyone out and leaves every uploaded photo broken
- Postgres sits on a network of its own, `db`, which only Authwall joins:
  the app behind Authwall cannot reach the database or try its password
- its password is `DB_PASSWORD`, from `.env` beside the file: make one before
  the first start, `test -e .env || echo "DB_PASSWORD=$(openssl rand -hex 16)" > .env`,
  which keeps an `.env` already there; without the line `docker compose`
  stops and says so
- for MySQL instead, swap the image and the URL scheme:
  `AUTHWALL_DB: mysql://authwall:${DB_PASSWORD}@mysql/authwall`
  (the [getting-started walkthrough](getting-started.md) is a full MySQL stack)

### Two copies, one database

Two Authwall containers on one Postgres, behind one Caddy: either copy answers
any request, so one can restart or fail while the other keeps everyone signed
in. Save this `Caddyfile` next to `docker-compose.yaml`:

```
:3000 {
    reverse_proxy authwall-1:3000 authwall-2:3000 {
        health_uri /auth/health
        lb_try_duration 5s
    }
}
```

```yaml
x-authwall: &authwall
  image: vbarbarosh/authwall
  restart: unless-stopped
  environment:
    AUTHWALL_PUBLIC_URL: http://localhost:3000
    AUTHWALL_UPSTREAM_URL: http://app:8080
    AUTHWALL_DB: postgres://authwall:${DB_PASSWORD:?put DB_PASSWORD=<a password> in .env, as docs/getting-started.md says}@postgres/authwall
  volumes:
    - ./data/authwall:/app/data
  networks:
    - default
    - db
  depends_on:
    - postgres
    - app

services:

  caddy:
    image: caddy:alpine
    restart: unless-stopped
    ports:
      - 3000:3000
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
    depends_on:
      - authwall-1
      - authwall-2

  authwall-1: *authwall
  authwall-2: *authwall

  postgres:
    image: postgres:17
    restart: unless-stopped
    environment:
      POSTGRES_DB: authwall
      POSTGRES_USER: authwall
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - ./data/postgres:/var/lib/postgresql/data
    networks:
      - db

  app:
    image: jmalloc/echo-server
    restart: unless-stopped

networks:
  default: {}
  db:
    internal: true
```

- sessions, tokens and sign-in links live in Postgres: signed in on one copy
  is signed in on both, and signing out on one ends the session on both
- the database's password is `DB_PASSWORD`, from `.env`, as in
  [Back it with PostgreSQL](#back-it-with-postgresql)
- both copies share `./data/authwall`, so they sign cookies with the same
  `secret.key` and serve the same profile pictures; on two machines, set the
  same [`AUTHWALL_SECRET`](config.md#authwall_secret) on both and share
  `data/uploads`, or a cookie from one copy is refused by the other
- Caddy asks each copy's `/auth/health` and sends a request on to the other
  copy when one does not answer: stop one, and the other answers every request
- each copy counts sign-in tries on its own: with two, an address gets up to
  twice as many before **Too many requests**
- one proxy in front is what the default
  [`AUTHWALL_TRUST_PROXY=hops/1`](config.md#authwall_trust_proxy) expects, so
  the limits and the audit log see each client's own address
- the two copies start together on an empty database: the second waits while
  the first applies the migrations

### The full setup

Everything from the progression above in one file: a seeded admin, personal
access tokens, and WebSockets, on Postgres.

```yaml
services:

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://localhost:3000
      AUTHWALL_UPSTREAM_URL: http://app:8080
      AUTHWALL_DB: postgres://authwall:${DB_PASSWORD:?put DB_PASSWORD=<a password> in .env, as docs/getting-started.md says}@postgres/authwall
      AUTHWALL_SEED: 'admin:${ADMIN_PASSWORD:?put ADMIN_PASSWORD=<a password> in .env}:admin@myapp.test'
      AUTHWALL_PERSONAL_ACCESS_TOKENS: "true"
      AUTHWALL_WEBSOCKETS: "true"
      AUTHWALL_TRUST_PROXY: none
    ports:
      - 3000:3000
    volumes:
      - ./data/authwall:/app/data
    networks:
      - default
      - db
    depends_on:
      - postgres
      - app

  postgres:
    image: postgres:17
    restart: unless-stopped
    environment:
      POSTGRES_DB: authwall
      POSTGRES_USER: authwall
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - ./data/postgres:/var/lib/postgresql/data
    networks:
      - db

  app:
    image: jmalloc/echo-server
    restart: unless-stopped

networks:
  default: {}
  db:
    internal: true
```

- [`AUTHWALL_SEED`](config.md#authwall_seed) creates the `admin` user on first
  boot; its password is `ADMIN_PASSWORD`, from `.env` too: make one before the
  first start, `echo "ADMIN_PASSWORD=$(openssl rand -hex 16)" >> .env`, sign in
  with it and change it from the profile
- [personal access tokens](config.md#authwall_personal_access_tokens) let
  signed-in users mint bearer tokens, and
  [`AUTHWALL_WEBSOCKETS`](config.md#authwall_websockets) proxies upgrades that
  authenticate with a browser session cookie or bearer token
- it runs over plain HTTP here; in production set `AUTHWALL_PUBLIC_URL` to your
  `https://` origin and the session cookie becomes `Secure` automatically
  (see [Deployment](deployment.md)); with that HTTPS proxy in front, drop
  `AUTHWALL_TRUST_PROXY` for the default `hops/1`, and publish only the proxy
- the database's password is `DB_PASSWORD`, from `.env`, as in
  [Back it with PostgreSQL](#back-it-with-postgresql)

To stop the stack and wipe users, sessions, and the secret:

```sh
docker compose down && rm -rf data
```

### Several apps, one sign-in

Two apps on their own subdomains, one Authwall in front of both: signed in on
one, signed in on the other. Authwall hands every request to Caddy, which
picks the app by its domain. Save this `Caddyfile` next to
`docker-compose.yaml`:

```
{
    servers {
        trusted_proxies static private_ranges
    }
}

http://notes.myapp.test {
    reverse_proxy notes:8080
}

http://wiki.myapp.test {
    reverse_proxy wiki:8080
}
```

```yaml
services:

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://notes.myapp.test:3000
      AUTHWALL_UPSTREAM_URL: http://caddy
      AUTHWALL_UPSTREAM_MODE: proxy
      AUTHWALL_COOKIE_DOMAIN: myapp.test
      AUTHWALL_TRUST_PROXY: none
    ports:
      - 3000:3000
    volumes:
      - ./data/authwall:/app/data
    depends_on:
      - caddy

  caddy:
    image: caddy:alpine
    restart: unless-stopped
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
    depends_on:
      - notes
      - wiki

  notes:
    image: jmalloc/echo-server
    restart: unless-stopped

  wiki:
    image: jmalloc/echo-server
    restart: unless-stopped
```

To try it on your own machine, add both names to `/etc/hosts`:

```
127.0.0.1 notes.myapp.test wiki.myapp.test
```

- [`AUTHWALL_COOKIE_DOMAIN`](config.md#authwall_cookie_domain) gives the
  session cookie to every `*.myapp.test`: one sign-in covers both apps
- [`AUTHWALL_UPSTREAM_MODE=proxy`](config.md#authwall_upstream_mode) keeps
  each request's own `Host`, so Caddy can tell the apps apart
- each domain has the sign-in page under its own `/auth`; links in emails and
  provider callbacks go to `AUTHWALL_PUBLIC_URL`, and bring the person back
  to the domain the sign-in began on, any host under `AUTHWALL_COOKIE_DOMAIN`
- Authwall faces the clients itself here, with no proxy in front, so
  `AUTHWALL_TRUST_PROXY=none` keeps a client from naming its own address in
  `X-Forwarded-For`
- Caddy trusts Authwall, the one that reaches it (`trusted_proxies`): the
  apps get the `X-Forwarded-Proto` and `-Host` Authwall set, and the
  client's address first in `X-Forwarded-For`. Caddy would put its own
  view of Authwall's connection there, and behind a TLS terminator an
  `https://` visit would reach the apps as `http`
- a page of one app may send JSON to the other with the person's cookies
  (`credentials: 'include'`): Authwall answers the browser's question
  before it, a CORS preflight, for every page under `myapp.test`, and never
  passes it on; the app answers the request itself, with
  `Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials`
- another app is one more block in the `Caddyfile` and one more service; for
  three apps, see the [reverse-proxy example](examples/authwall-proxy-caddy/)

### Health checks, errors to Sentry

Docker checks every 30 seconds that Authwall still answers, and its errors go
to Sentry. The rest is the [Protect an app](#protect-an-app) file as it was.
Needs a Sentry project; its DSN is under the project's settings,
**Client Keys**.

```yaml
services:

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://localhost:3000
      AUTHWALL_UPSTREAM_URL: http://app:8080
      AUTHWALL_SENTRY_DSN: https://public@example.ingest.sentry.io/1
      AUTHWALL_SENTRY_ENVIRONMENT: production
      AUTHWALL_TRUST_PROXY: none
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/auth/health"]
      interval: 30s
      timeout: 5s
      retries: 3
    ports:
      - 3000:3000
    volumes:
      - ./data/authwall:/app/data
    depends_on:
      - app

  app:
    image: jmalloc/echo-server
    restart: unless-stopped
```

- `docker compose ps` shows the container `healthy` once
  [`/auth/health`](deployment.md#health-checks) answers `200 OK`, and
  `unhealthy` after three misses in a row; the image has no curl, so its
  `wget` asks
- the check says the process answers, not that its database does: a copy
  whose database has stopped answering still shows `healthy`
- Docker only marks the container, and `restart: unless-stopped` acts only
  when the process exits; a balancer or an orchestrator in front acts on the
  mark
- Sentry gets the exceptions, such as a database that stops answering; a wrong
  password or **Too many requests** is an answer to the user and is not sent
- an event names the release, `authwall@<version>`, and the environment;
  cookies, the `Authorization` header and form fields are kept out of it
  ([what is sent](config.md#sentry))
- add `AUTHWALL_SENTRY_TRACES_SAMPLE_RATE: "0.05"` to trace 5% of requests too

### Your nginx asks Authwall

nginx keeps serving the app, and before each request asks Authwall whether
the person is signed in (`auth_request`). Authwall serves its sign-in pages
under `/auth` and never carries the app's traffic. Save this as
`authwall.conf` next to `docker-compose.yaml`:

```nginx
# The browser's cookies without Authwall's own: the app never sees it.
map $http_cookie $cookie_without_authwall {
    default $http_cookie;
    "~^authwall\.sid=[^;]*(?:;\s*)?(?<rest>.*)$" $rest;
    "~^(?<head>.*?);\s*authwall\.sid=[^;]*(?<tail>.*)$" "$head$tail";
}

# The app's own Authorization without Authwall's token (awp_…).
map $http_authorization $authorization_without_authwall {
    default $http_authorization;
    "~^(?i:bearer)\s+awp_" "";
}

server {
    listen 80;
    # Redirects keep the port the browser used (3000 below), not nginx's 80.
    absolute_redirect off;

    location /auth/ {
        proxy_pass http://authwall:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        auth_request /_auth;
        auth_request_set $auth_user $upstream_http_x_auth_user;
        auth_request_set $authwall_status $upstream_status;
        auth_request_set $authwall_retry_after $upstream_http_retry_after;
        # Sign-in, or the address to confirm, with the page asked in it.
        auth_request_set $authwall_redirect $upstream_http_x_auth_redirect;
        error_page 401 403 = @authwall_redirect;
        # auth_request turns any other answer into its own 500.
        error_page 500 = @authwall_other;

        proxy_pass http://app:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Auth-User $auth_user;
        proxy_set_header Authorization $authorization_without_authwall;
        proxy_set_header Cookie $cookie_without_authwall;
        # The client's address as nginx has it, and the host asked; what an
        # app reads to decide them again, or the path, does not go on.
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Forwarded "";
        proxy_set_header X-Original-URL "";
        proxy_set_header X-Rewrite-URL "";
        proxy_set_header X-Original-Host "";
        proxy_set_header X-Host "";
        proxy_set_header X-Client-IP "";
        proxy_set_header True-Client-IP "";
        proxy_set_header CF-Connecting-IP "";
        proxy_set_header X-Cluster-Client-IP "";
        proxy_set_header X-ProxyUser-IP "";
        proxy_set_header Client-IP "";
        proxy_set_header X-Forwarded "";
        proxy_set_header Forwarded-For "";
        proxy_set_header X-Originating-IP "";
        proxy_set_header X-Remote-IP "";
        proxy_set_header X-Remote-Addr "";
        proxy_set_header X-Original-Forwarded-For "";
        proxy_set_header Proxy-Client-IP "";
        proxy_set_header WL-Proxy-Client-IP "";
        proxy_set_header Fastly-Client-IP "";
        proxy_set_header Fly-Client-IP "";
        proxy_set_header X-Azure-ClientIP "";
        proxy_set_header X-Envoy-External-Address "";
        proxy_set_header DO-Connecting-IP "";
        proxy_set_header X-AppEngine-User-IP "";
        proxy_set_header CF-Pseudo-IPv4 "";
        proxy_set_header X-HTTP-Host-Override "";
        proxy_set_header X-Original-URI "";
        # The X-Forwarded-… and X-Auth-… names an app or another gateway
        # uses for the client, the path or the user, as Traefik,
        # oauth2-proxy and Envoy set them: emptied by name, where
        # Authwall's built-in proxy drops every one by its prefix.
        proxy_set_header X-Forwarded-Port "";
        proxy_set_header X-Forwarded-Prefix "";
        proxy_set_header X-Forwarded-Path "";
        proxy_set_header X-Forwarded-Uri "";
        proxy_set_header X-Forwarded-Method "";
        proxy_set_header X-Forwarded-Server "";
        proxy_set_header X-Forwarded-Ssl "";
        proxy_set_header X-Forwarded-Scheme "";
        proxy_set_header X-Forwarded-Protocol "";
        proxy_set_header X-Forwarded-Client-Cert "";
        proxy_set_header X-Forwarded-User "";
        proxy_set_header X-Forwarded-Email "";
        proxy_set_header X-Forwarded-Preferred-Username "";
        proxy_set_header X-Forwarded-Groups "";
        proxy_set_header X-Forwarded-Access-Token "";
        proxy_set_header X-Auth-Request-User "";
        proxy_set_header X-Auth-Request-Email "";
        proxy_set_header X-Auth-Request-Preferred-Username "";
        proxy_set_header X-Auth-Request-Groups "";
        proxy_set_header X-Auth-Request-Access-Token "";
    }

    location = /_auth {
        internal;
        proxy_pass http://authwall:3000/auth/sidecar;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Original-URI $scheme://$host$request_uri;
        proxy_set_header X-Original-Method $request_method;
        proxy_set_header Content-Length "";
        proxy_pass_request_body off;
    }

    location @authwall_redirect {
        return 302 $authwall_redirect;
    }

    # Authwall refused the request itself: its status, with its wait; a
    # failure of Authwall stays a 500.
    location @authwall_other {
        if ($authwall_status = 429) {
            add_header Retry-After $authwall_retry_after always;
            return 429;
        }
        if ($authwall_status = 431) { return 431; }
        if ($authwall_status = 400) { return 400; }
        return 500;
    }
}
```

```yaml
services:

  nginx:
    image: nginx:alpine
    restart: unless-stopped
    ports:
      - 3000:80
    volumes:
      - ./authwall.conf:/etc/nginx/conf.d/default.conf:ro
    depends_on:
      - authwall
      - app

  authwall:
    image: vbarbarosh/authwall
    restart: unless-stopped
    environment:
      AUTHWALL_PUBLIC_URL: http://localhost:3000
    volumes:
      - ./data/authwall:/app/data

  app:
    image: jmalloc/echo-server
    restart: unless-stopped
```

- signed in, a request goes on to the app with
  [`X-Auth-User`](security.md#the-x-auth-user-trust-boundary); signed out,
  the browser goes to the sign-in page and comes back to the page it asked,
  its query too; `403` sends it to confirm its email first
- a client Authwall refuses itself gets Authwall's status: `429` with its
  `Retry-After` after too many wrong tokens, `400` or `431` for headers it
  cannot read; nginx's own `500` is left for a failure of Authwall
- Authwall needs no `AUTHWALL_UPSTREAM_URL`: nginx serves the app
- the app never sees Authwall's cookie or Authwall's own token; its own
  `Authorization` reaches it; nginx sets `X-Auth-User` over any a client
  sends
- nginx empties the headers Authwall's built-in proxy drops, by their
  names, and sets the client's address and the host itself. It empties the
  `X-Forwarded-…` and `X-Auth-…` names an app or another gateway uses for
  the client, the path or the user too, as `X-Forwarded-Prefix`,
  `X-Forwarded-User` and `X-Auth-Request-Email`; it drops none by a
  prefix: one of another name a client sends still reaches the app, which
  takes the user from `X-Auth-User` alone
- no WebSocket goes through: nginx asks no upgrade of the app. Authwall
  decides on the handshake alone and is not in the socket's path, so
  nothing would check the page's `Origin` or end an open socket at
  sign-out, as its own proxy does
  ([WebSockets behind Authwall](#websockets-behind-authwall)): an app with
  sockets goes behind that one
- the app's answers go to the browser as the app wrote them: the app must
  never set a cookie named `authwall.sid`, which would replace the user's
  session
- publish only nginx: an app reachable another way skips the check
- a page of another app that sends JSON here asks first, with no cookies (a
  CORS preflight): answer it in nginx, as the
  [sidecar example](examples/authwall-sidecar-nginx/) does; Authwall would
  send it to sign-in, and the app must not see it
- several domains on one nginx: the
  [sidecar example](examples/authwall-sidecar-nginx/)

## Going further

- [Getting started](getting-started.md) — the same progression as a Docker
  Compose walkthrough with MySQL.
- [Deployment](deployment.md) — HTTPS, production databases, health checks,
  and the production checklist.
- [Deployment examples](examples/) — runnable Compose setups for the direct,
  reverse-proxy, and sidecar topologies.
