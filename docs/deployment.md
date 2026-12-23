# Deployment

[Getting started](getting-started.md) gets Authwall running. This page covers
what to change when moving from a trial to a real deployment: HTTPS, a durable
secret, a production database, logging, and health checks.

For the exact syntax and defaults of every variable mentioned here, see the
[configuration reference](config.md).

## Runnable examples

[`examples/`](examples/) holds self-contained Docker Compose setups for the
common topologies — Authwall as the entrypoint, behind nginx or Caddy, or as a
sidecar auth checker. Each is runnable with `docker compose up` and is a good
starting point to copy from. See [`examples/README.md`](examples/README.md) for
a chooser.

## The Docker image

Authwall is published as `vbarbarosh/authwall` on Docker Hub. The image:

- runs as the non-root `node` user (1000), which writes `/app/data` alone:
  the program in the image is root's, so a process taken over cannot
  rewrite the code it runs;
- can run with a read-only root file system (`docker run --read-only`, or
  `read_only: true` in a Compose file), `/app/data` on a writable volume;
- uses `dumb-init` as PID 1 for correct signal handling;
- runs `node` and nothing else: it carries no `npm` or `npx`, so a script
  that ran `npm` inside the container runs `node` instead;
- sets `NODE_ENV=production`, `LISTEN=::`, `PORT=3000`, and
  `AUTHWALL_LOGGER=stdout` by default; a blank `LISTEN=` in an env file
  keeps that `::`;
- answers on every address of the container, IPv6 and IPv4, so an IPv6
  Kubernetes pod or a Compose network with `enable_ipv6` reaches it;
- is tagged per release by its version (`:1.12.0`), its major version (`:1`)
  and its commit's first 12 hex digits (`:da2bc828c8f7`), as well as
  `:latest`;
- is built once per release, and pushed as it was started and scanned: the
  release's run keeps the Trivy report of that image, named by its id
  ([Build and release](cli.md#build-and-release)).

Pin a version tag in production so deployments are reproducible.

## HTTPS and the public URL

Authwall does not terminate TLS itself. In production it runs behind a TLS
terminator — a reverse proxy (nginx, Caddy) or a cloud load balancer — that
holds the certificate and forwards plain HTTP to Authwall:

```
client → TLS terminator (HTTPS) → authwall → your app
```

```mermaid
flowchart LR
    client -->|HTTPS| tls["TLS terminator"] -->|HTTP| authwall --> app["your app"]
```

Set [`AUTHWALL_PUBLIC_URL`](config.md#authwall_public_url) to the externally
visible HTTPS URL. This value builds the links in emails and OAuth redirects,
and — importantly — it drives the default of
[`AUTHWALL_COOKIE_SECURE`](config.md#session-cookie): when `AUTHWALL_PUBLIC_URL`
begins with `https://`, the session cookie is marked `Secure` automatically.

```sh
AUTHWALL_PUBLIC_URL=https://auth.myapp.test
```

When OAuth providers are configured, their redirect URLs must use this same
public HTTPS origin — see [OAuth providers](oauth-providers.md).

## The session secret

Authwall derives its session secret from one root secret, so that value
must stay **stable across restarts**. Resolution order:

1. `AUTHWALL_SECRET` if it is set (must be at least 32 characters);
2. otherwise `/app/data/secret.key` if that file exists;
3. otherwise a new random secret is generated and written to that file.

For a single host, persisting `/app/data` (so `secret.key` survives restarts)
is enough. When secrets are managed by an orchestrator or an external secret
store — or when more than one Authwall instance must share sessions — set
`AUTHWALL_SECRET` explicitly and identically on every instance.

`AUTHWALL_SECRET` replaces `secret.key`, not the folder: keep `/app/data`
either way. People's profile photos live in its `uploads/`, and a deploy
that starts with an empty folder loses every one of them.

Generate one with [`bin/random-secret`](cli.md#secrets-and-hashing). Rotating
the secret invalidates all existing sessions and CSRF tokens by design.

## Database

Authwall supports SQLite (default), MySQL, and PostgreSQL, selected by
[`AUTHWALL_DB`](config.md#authwall_db).

- **SQLite** — the default when `AUTHWALL_DB` is unset. Fine for a single
  instance; the database file lives under the data directory, which must be on
  a persistent volume. A [command](cli.md) may write to it while Authwall
  runs: each waits for the other's write, up to 5 seconds.
- **MySQL / PostgreSQL** — set `AUTHWALL_DB` to a `mysql://` or `postgres://`
  URI. Use this when you want managed backups, or when running more than one
  Authwall instance against shared state. Each copy opens up to 10
  connections: see [`AUTHWALL_DB`](config.md#authwall_db). Give its user
  every right on that database (`GRANT ALL ON authwall.*` on MySQL):
  Authwall makes and changes its tables itself.

A PostgreSQL database must be in UTF8. One in LATIN1 cannot keep a name in
Cyrillic or with an emoji, one in SQL_ASCII counts a column's length in
bytes, so the start stops on either, naming the encoding. Make a UTF8 one,
and with Authwall stopped move the data of the old one over:

```sh
psql -c "CREATE DATABASE authwall_utf8 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0"
pg_dump authwall | psql authwall_utf8
```

Then point `AUTHWALL_DB` at `authwall_utf8`. `TEMPLATE template0` and the
`C` locale let the server make UTF8 whatever its own default is.

Authwall's own connections set what it reads and writes by, whatever the
administrator set for the server, the database or the role: on MySQL they
drop `NO_BACKSLASH_ESCAPES` from `sql_mode`, on PostgreSQL they set
`DateStyle` to ISO and `standard_conforming_strings` on. Every other app
keeps the server's settings.

Pending migrations are applied automatically when Authwall starts — there is no
separate migration step to run for a deployed instance. On boot Authwall waits
for the database to accept connections before serving traffic.
A copy started while another applies them waits for it, up to a minute.
A migrations lock still held then, by a copy still at work, stops the
start, saying what holds it and what to do.
A start stopped in the middle of the migrations, killed by a probe, its
host gone, or refused a step by the database, for want of a right or of
room on its disk, leaves nothing to undo by hand: once the cause is put
right, the next start applies the migration it stopped in again, whole.
On MySQL, which commits each step of
a migration at once, the next start first takes back what that migration
made, then releases the stopped start's lock, and writes
`[migrations_lock_released]` naming the migration it took back, if any.
Until the release the lock stays set, so a start stopped again meanwhile
leaves the same work to the next one. A table or a column of another app
with the name of one of Authwall's stops the start, as before, and stays:
a table that holds rows always, anything else but in one case below.

On MySQL, each start holds a lock by name while it applies the migrations,
and so do `bin/migrate` and `bin/migrate-rollback --yes`, which take back
what a stopped start made the same way. MySQL ends the lock by name with the
connection that holds it. A start that finds it held waits, and the scripts
stop at once. Some cases still need a look:

- A long `ALTER TABLE` of a killed start goes on running on the server.
  The next start may stop on what it finds half done, with the lock still
  set; the one after takes the migration back.
- A start of an earlier version that the database refused a step, or one
  whose lock was released by hand, left a part of a migration that nothing
  tells from another app's table or column. Every start stops on it,
  "Table 'users' already exists" or "Duplicate column name". Once you know
  it is Authwall's, run `UPDATE knex_migrations_lock SET is_locked = 1`:
  the next start takes it back.
- A copy whose host went down holds the lock by name until MySQL finds its
  connection gone. A start that waited a minute stops, saying how to find
  that connection (`IS_USED_LOCK`) and end it (`KILL`).
- A copy of an earlier version takes no lock by name. Rolling out this
  version beside an earlier one that still has migrations of its own to
  apply is not covered: let one version apply them first.
- A start killed after a migration was recorded but before its lock was
  released leaves that migration whole: the next start looks at the next
  pending one, which it never began, and finds nothing of it, unless
  another app has an empty table of the name that one makes, or a column
  of a name it adds. That table or column would be taken for a part of it
  and dropped.
- On a Galera cluster, such as Percona XtraDB Cluster or MariaDB Galera
  Cluster, Authwall takes no lock by name: Percona's default strict mode
  refuses one, and on any Galera node it is that node's alone. A start
  stopped midway there is left as before this version: the next start
  stops on the lock after a minute, naming the statement that releases it,
  and once it is released, on what the stopped start had made. A MySQL
  group in which every server takes writes (multi-primary group
  replication) is not detected: its lock by name is one server's too, so
  copies that write through different servers are not covered.

## Cookies

The [session cookie](config.md#session-cookie) is normally fine with defaults,
but two cases need attention:

- **Subdomains** — if users reach Authwall and the app on different subdomains,
  set `AUTHWALL_COOKIE_DOMAIN` to the shared parent domain. The browser then
  sends the session cookie to every host under it: a host Authwall does not
  stand in front of gets the session, and can act as its user. Set it only
  when every host under the domain is behind Authwall or trusted as it is.
  It must hold the host of `AUTHWALL_PUBLIC_URL`, when that is set; Authwall
  refuses to start otherwise, since no browser would keep the cookie.
- **Cross-site** — `AUTHWALL_COOKIE_SAMESITE=none` requires
  `AUTHWALL_COOKIE_SECURE=true`; Authwall refuses to start otherwise.
- **Secure needs HTTPS** — `AUTHWALL_COOKIE_SECURE=true` requires an
  `https://` `AUTHWALL_PUBLIC_URL`; Authwall refuses to start otherwise,
  since no browser would keep the cookie.

The cookie lifetime is fixed at 30 days, counted from sign-in: use does not extend it.

## Forwarding to the upstream

Requests that are not under `/auth` are proxied to
[`AUTHWALL_UPSTREAM_URL`](config.md#authwall_upstream_url) — Authwall's single
upstream. For authenticated, non-public requests Authwall adds an `X-Auth-User`
header so the upstream can identify the user.

[`AUTHWALL_UPSTREAM_MODE`](config.md#authwall_upstream_mode) decides how requests
are forwarded: `direct` when one app sits behind Authwall, or `proxy` when the
upstream is a reverse proxy that fans out to several domains. Use
[`AUTHWALL_SET_HEADERS` / `AUTHWALL_UNSET_HEADERS`](config.md#authwall_set_headers)
to add or strip headers on proxied requests.

A connection to the upstream is used again within half a second, then Authwall
closes it, before the upstream does; one from a proxy in front of Authwall
stays open for fifteen minutes, longer than the usual proxies keep it. A
request sent just as the other side closes an idle connection is lost: the
person gets a `502`.

## Logging

The Docker image defaults to [`AUTHWALL_LOGGER=stdout`](config.md#authwall_logger),
which is correct for containers — a log collector or `docker logs` picks it up.
Use `daily` only when `/app/data` is on a persistent volume: the image
writes its files to `/app/data/logs`.
Every line a request writes carries its id, the one a person reads in
"An error occurred [req_…]": [finding a request](errors.md#finding-a-request).

## Error reporting

Set [`AUTHWALL_SENTRY_DSN`](config.md#sentry) to send every error to Sentry
([what reaches Sentry](errors.md#what-reaches-sentry)).
Authwall strips cookies, authorization headers, and request bodies, and redacts
OAuth `code` / `state` / `token` parameters before events are sent.

## Health checks

`GET /auth/health` is unauthenticated, returns `OK` with HTTP `200`, and sets an
`x-authwall-version` response header. Point container, orchestrator, or load
balancer liveness/readiness probes at it. It says the process answers and asks
nothing of the database: a copy whose database has stopped answering still
answers `200`, and still serves the app's
[public paths](config.md#authwall_public_paths), signed in or not, while
every request that needs the database fails.

```
GET /auth/health  →  200 OK
```

A starting copy answers once the migrations are applied, and its port is
closed until then. An upgrade whose migration takes a while on a large
database keeps it closed as long, and a liveness probe that gives up in the
meantime kills the start. The next start goes on from the migration it
stopped in, but one that takes longer than the probe waits never ends. On
Kubernetes, give the start its time with a `startupProbe`: the liveness and
readiness probes wait until it succeeds.

```yaml
startupProbe:
  httpGet:
    path: /auth/health
    port: 3000
  periodSeconds: 5
  failureThreshold: 120    # up to 10 minutes to start
livenessProbe:
  httpGet:
    path: /auth/health
    port: 3000
readinessProbe:
  httpGet:
    path: /auth/health
    port: 3000
```

Elsewhere, give the first check a delay or enough tries for the longest
migration you expect.

## Restricting access

By default registration is open — anyone can sign up. To run Authwall as a
gate for a known set of users, configure the
[access rules](config.md#access-rules) (`AUTHWALL_ALLOWED_EMAILS`,
`AUTHWALL_ALLOWED_DOMAINS`, and the deny lists). They apply to every sign-in
flow, including OAuth.

Per-IP [rate limiting](config.md#authwall_rate_limiting) is on by default;
leave it on unless an upstream proxy already throttles requests.

## Production checklist

- [ ] Pin a versioned image tag (e.g. `vbarbarosh/authwall:1.12.0`).
- [ ] Terminate TLS in front of Authwall.
- [ ] Set `AUTHWALL_PUBLIC_URL` to the HTTPS URL.
- [ ] Persist `/app/data`, with `AUTHWALL_SECRET` set too: it holds the
      profile photos and, unless `AUTHWALL_DB` names another, the database.
- [ ] With more than one instance, set the same `AUTHWALL_SECRET` on each
      and share `/app/data/uploads`.
- [ ] Use MySQL or PostgreSQL if you need backups or multiple instances.
- [ ] Confirm `AUTHWALL_COOKIE_SECURE` is `true` (automatic under HTTPS).
- [ ] Configure a real mailer if any email-based flow is enabled.
- [ ] Restrict registration with the access rules if sign-up should not be open.
- [ ] Wire `/auth/health` into your liveness/readiness probes, with a
      startup probe that leaves time for the migrations.
- [ ] Set `AUTHWALL_SENTRY_DSN` if you want error reporting.
