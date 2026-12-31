# CLI tools

The `bin/` directory holds small command-line tools for running, building, and
operating Authwall. They fall into six groups.

Most tools assume a source checkout with dependencies installed (`npm install`)
and are run from the repository root, e.g. `bin/activity-summary day`.

The install runs no install script of a dependency, as `allowScripts`
in `package.json` says, and needs no compiler: `bcrypt` and
`better-sqlite3` load the binaries they ship for Linux, macOS and
Windows on x64 and arm64. On another platform, set those two to `true`
there and have Python, `make` and a C++ compiler: npm then builds them.
A new dependency with an install script needs its own decision there,
`npm install-scripts deny <package>` or `approve`: until then the image
build stops at it.

A command that works on what an Authwall has kept (`bin/migrate-rollback`,
`bin/activity-summary`, `bin/provider-connect`, `bin/password-set` and
`bin/account-remove`) refuses a SQLite file that is not there, and makes none:
check the path in [`AUTHWALL_DB`](config.md#authwall_db), and in a container
that the data folder is mounted.

## Running and development

| Command         | What it does                                                                                       |
|-----------------|----------------------------------------------------------------------------------------------------|
| `bin/configure` | Install the dependencies and the Playwright browsers, and check commit titles, after a `git pull`. |
| `bin/clean`     | Delete everything not committed but `data/`, and the containers and images: a fresh clone is left. |
| `bin/run`       | Start Authwall (`npm start`).                                                                      |
| `bin/watch`     | Start in watch mode — restarts on file changes, loads `.env` (`npm run watch`).                    |
| `bin/test`      | Run the full test suite: unit, API, and end-to-end (`npm run test`).                               |

Where `data/env` is there and `.env` is not, `bin/configure` makes `.env`
a link to it: settings kept there outlive `bin/clean`, which deletes
`.env`.

`bin/configure` points git at `.githooks/` (`core.hooksPath`): a
commit whose title breaks the commit rules is refused, and told what to
write. A title is `scope: what changes`, the scope one or two words, all
lowercase, 72 characters at most, as
`docs: the image tags a release pushes`. `git commit --no-verify`
commits it as it is. Without `node` in the PATH, as a desktop git
client may start it, or without the npm packages, as in a worktree
where `npm install` has not run, the title is let through unchecked,
and said so. A clone that runs hooks of its own, in `.git/hooks` or
another `core.hooksPath`, keeps them, and `bin/configure` says titles
are not checked there. git runs no `commit-msg` for a revert, a
cherry-pick or a rebase's picks.

`bin/clean` does the same as putting `data/` aside, cloning the
repository again and putting `data/` back. Everything else that is not
committed goes for good, with no question: `node_modules/`, `build/`,
`.env`, new files, edits. `data/` stays, with the database, `secret.key`
and the photos in it, and so do commits, branches and stashes.
`bin/configure` makes the checkout work again.

`.env` goes with every secret in it, while `data/mysql` keeps the
`DB_PASSWORD` it was made with: given another one, Authwall cannot sign
in to its database. Before the first `bin/clean`, move the file to
`data/env` and leave a link in its place:

```sh
mv .env data/env
ln -s data/env .env
```

`bin/clean` then deletes the link alone. Make it again, and the stack
starts as before.

The containers that `docker compose` started in this folder go too, and
the images that `docker-compose.yaml` names, which are pulled or built
again. A container started by hand, or by `docker compose` below this
folder, as in `docs/examples/`, or through a symlink to it, goes on: end
it first. Where `docker` points to another machine, that machine's go.

`bin/clean --remove-data` deletes `data/` too. What a container wrote
there as another user is not yours to delete: it is named, and the
script fails. `podman unshare rm -rf data` deletes it, or
`sudo rm -rf data` where docker is real; then run it again. Any other
argument prints the usage and deletes nothing: see first what would go
in `git status --short --ignored`, less its lines of `data/`.

The suites stop at once where `NODE_ENV` is `production`: there
`AUTHWALL_DB` may name the empty database of an install, which a run
would take as its own. Unset it to run them; npm sets it for its scripts
too where its `omit` setting holds `dev`.

## Database migrations

| Command                      | What it does                                                         |
|------------------------------|----------------------------------------------------------------------|
| `bin/migrate`                | Apply all pending migrations.                                        |
| `bin/migrate-make <name>`    | Create a new migration file.                                         |
| `bin/migrate-rollback`       | Name the migrations of the most recent batch; roll nothing back.     |
| `bin/migrate-rollback --yes` | Roll back the most recent migration batch.                           |

They work on the database [`AUTHWALL_DB`](config.md#authwall_db) names, the
one the server migrates when it starts, and print which one first.
`bin/migrate` applies the pending migrations in one batch, and
`bin/migrate-rollback --yes` rolls the latest batch back. The server applies
each migration as a batch of its own, so on a database it migrated, a
rollback undoes the latest migration; on one `bin/migrate` made, the latest
batch is every migration, and a rollback drops every table with its rows.
So `bin/migrate-rollback` alone names the migrations that would go, the
last applied first, rolls nothing back and exits 1; with nothing to roll
back it says so and exits 0. Through npm it is
`npm run migrate:rollback -- --yes`.

On MySQL `bin/migrate` and `bin/migrate-rollback --yes` take the migrations'
lock by name, as a starting server does
([Deployment](deployment.md#database)): while another run holds it, they stop
at once, saying so, and a server starting meanwhile waits for them. After a
run stopped in the middle of the migrations, both first take back what that
run made of the migration it stopped in, as the next start would, and say so;
then `bin/migrate` applies the pending migrations, and
`bin/migrate-rollback --yes` rolls the latest batch back. On a Galera cluster
they take no lock by name and take nothing back, and neither does a starting
server. `bin/migrate-rollback` alone only reads: it takes no lock and takes
nothing back.

> [!NOTE]
> When the server starts, it applies pending migrations automatically (see
> [Getting started](getting-started.md)). You do not normally need `bin/migrate`
> for a deployed instance — it is a development convenience.

## Secrets and hashing

| Command                        | What it does                                                                                     |
|--------------------------------|--------------------------------------------------------------------------------------------------|
| `bin/random-secret`            | Print a random 32-character secret, suitable for [`AUTHWALL_SECRET`](config.md#authwall_secret). |
| `bin/password-hash`            | Print a bcrypt hash of a password typed or piped in, using the configured cost factor.           |

`bin/password-hash` makes the `password_hash` of a seed user: a line of
[`AUTHWALL_SEED_FILE`](config.md#authwall_seed_file), or an entry in
`config/settings.yaml`. It reads the password from stdin: typed at its
prompt, which shows nothing, then once more, so that a typo is caught;
or piped in, on one line. A password on its command line is refused,
for `ps` shows it to every user of the machine and the shell's history
keeps it. The image has it too:
`docker run --rm -it vbarbarosh/authwall bin/password-hash` to type it,
`-i` in place of `-it` to pipe it in.
A password longer than 72 bytes, what bcrypt reads, is refused and no hash
is printed: bcrypt would drop the rest.

```sh
bin/random-secret
bin/password-hash
bin/password-hash < password.txt
```

## Build and release

| Command                           | What it does                                                                                                                                       |
|-----------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| `bin/build`                       | Build the Docker image, stamping version/revision/source/created build args; it ends with `bin/self-check`. Tags `vbarbarosh/authwall` by default. |
| `bin/self-check [image]`          | Start the image as a fresh deployment does and probe it: `/auth/health`, the sign-in page, `bin/password-hash`, `bin/activity-summary`, `bin/provider-connect`. |
| `bin/release major\|minor\|patch` | Bump the version, commit it, tag it, and push the commit and the tag; the tag's run tests and releases.                                            |
| `bin/deploy <image>`              | Push an image `bin/build` made, by its id, under its version, major, revision and `latest` tags; it builds nothing. The release run calls it.      |
| `bin/build-docs`                  | Build the documentation site from `docs/` into `build/docs/`; the release run publishes it to GitHub Pages.                                        |

`master` is the one branch, and a release is made from it only. `bin/release`
refuses on another branch, on uncommitted changes, with no line under
`## Unreleased` of the changelog, or when `master` is behind
`origin/master`; it runs no tests and builds and pushes no image. Those
lines get their heading, the version and the day of the release. It pushes
`master` and its own tag together, or neither, and no other tag: a failed push
takes its commit and its tag back, so the next run makes the same version. The
`v*` tag it pushes starts `.github/workflows/release.yml`: the tag must be the
version's, on `master`, and the newest `v*` tag there, the checks every push
gets (`.github/workflows/node.js.yml`) run again on the tagged commit, and only
then `bin/deploy` pushes the image, one release at a time, and the docs of the
release go to GitHub Pages, unless a newer release is there. `bin/deploy`
refuses unless `HEAD` is the tag of `package.json`'s version and the working
tree is clean. `bin/build` ends with `bin/self-check`, so an image that does
not start, or lacks a tool the docs promise, is never pushed (PROJ-30).

The image is built once, by the checks, and that same image is pushed:

1. The checks' `build` job runs `bin/build`, saves the image as the run's
   artifact `image`, and scans that file with Trivy. The report, of every
   package in the image and every finding, is the artifact
   `trivy-report-sha256-…`, named by the image's id; it is kept 90 days.
   The scan reports and stops nothing.
2. The `release` job loads the artifact and runs `bin/deploy` with the id.
   It is the one job that holds the Docker Hub token, and it installs
   nothing and runs no test or build. `bin/deploy` refuses an image whose
   version and revision labels are not the tag's, and builds nothing.
   `latest` stays with the newest release, a major tag with the newest of
   that major: a release that ends after a newer one, its checks slower or
   its failed push run again, goes out under its own version and leaves
   them there.
3. The run's summary names the image's id and the digest Docker Hub gave it.

## Letting a person in

`bin/provider-connect <provider> <address>` connects a Google, GitHub,
Microsoft, X or Discord account to the account at its address, for a person
nothing else that is on signs in. Their sign-in is refused with *"An account
already uses this address: ask your administrator to connect this Google
account to it"*. It happens when:

- their provider account was deleted and made again: the address is the
  same, but Authwall knows a provider account by its id, and that is new;
- Authwall moved to another Microsoft app registration: Microsoft gives each
  app an id of its own for the same person;
- they signed in with a password before, and only the provider is on now, as
  once its variables are set [in `auto` mode](sign-in-flows.md#auto-mode).

Alone it names the account and the sign-in that was refused, with its time,
address and browser, connects nothing and exits 1. Check with the person that
both are theirs: an address may have gone to somebody else since. Then run it
with `--yes`:

```sh
docker exec authwall bin/provider-connect google ann@myapp.test
docker exec authwall bin/provider-connect google ann@myapp.test --yes
```

Their next sign-in opens the account they had. The account of that provider
it had before signs in to it no more. `<provider>` is `google`, `github`,
`microsoft`, `twitter` or `discord`.

Many people refused at once, after a provider turned the passwords off, need
no command: turn the passwords on beside it, as
`AUTHWALL_FLOWS=email,google`, and each signs in and connects the provider
from the profile.

## Operations and reporting

Two read-only tools summarize what an Authwall instance has been doing.

### `bin/activity-summary`

Summarizes authentication events (sign-ins, sign-ups, password changes, and so
on) recorded in the database over a time window. With no arguments, it shows
the last 24 hours, ending when the command runs. Text output always includes
the selected period and its exact UTC start and end timestamps, even when
there are no events.

It lists every event of the period, a line each, and the totals last: after a
night of password guessing, `bin/activity-summary day | tail` prints the
totals without the 200,000 lines above them.

```
Usage: bin/activity-summary [day|several-days|week|<days>d] [options]

Default: the last 24 hours, ending now. Timestamps are shown in UTC.

Options:
  --days N       Summarize the last N days
  --since DATE   Start date/time, inclusive
  --until DATE   End date/time, exclusive; defaults to now
  --json         Print the summary as JSON
  -h, --help     Show this help

Examples:
  bin/activity-summary day
  bin/activity-summary several-days
  bin/activity-summary week
  bin/activity-summary --since 2026-05-01 --until 2026-05-08
```

It reads the database configured by [`AUTHWALL_DB`](config.md#authwall_db).
For a Dockerized deployment, run it inside the Authwall container so it sees the
same configuration: `docker exec <container> bin/activity-summary day`.

### `bin/log-summary`

Summarizes HTTP requests from the daily log files Authwall writes when
[`AUTHWALL_LOGGER=daily`](config.md#authwall_logger).

```
Usage: bin/log-summary [today|yesterday|YYYY-MM-DD|PATH] [options]

Options:
  --date YYYY-MM-DD  Read app-YYYY-MM-DD.log from the logs directory
  --file PATH        Read an explicit log file
  --logs-dir DIR     Directory containing daily app-YYYY-MM-DD.log files
  --query            Group by full URL path including query string
  --group GLOB       Collapse matching METHOD path values into one count row
  --json             Print the summary as JSON
  -h, --help         Show this help

Examples:
  bin/log-summary today
  bin/log-summary yesterday
  bin/log-summary 2026-04-26 --logs-dir data/authwall/logs
  bin/log-summary today --group "GET /t/1024/*"
  bin/log-summary --file data/authwall/logs/app-2026-04-26.log
```

`--group` collapses many similar paths into a single row — for example,
`--group "GET /t/*"` reports all `GET /t/...` requests as one count instead of
one row per id.

A request counts on the day it ended, in UTC as the files are. One that runs
over midnight has its first line in the file of the day it began, and that
file is read for it where it lies beside this one.

Its `IP` is the address Authwall took as the client, under
[`AUTHWALL_TRUST_PROXY`](config.md#authwall_trust_proxy), as the rate limits
and the sign-in history take it: the `client=` its `[req_begin]` line names.
An address a client wrote itself in `X-Forwarded-For` or `X-Real-IP` counts
only where that setting trusts it. A log an earlier version wrote names no
`client=`: its requests count under the address each came from, the
proxy's when Authwall runs behind one.

### `bin/password-set`

Sets a new password for a person who forgot theirs, where no mail service
sends them a reset link.

```
Usage: bin/password-set <account>
```

`<account>` is an address, confirmed or not, a username, or the uid the app
gets in `X-Auth-User`, `awuser_…`: the one name of an account that has a
provider alone. The command names the account, then takes the password as
`bin/password-hash` does: typed twice at a prompt that shows nothing, or
piped in, on one line. One on its command line is refused.

```sh
docker exec -it authwall bin/password-set bob
docker exec -i authwall bin/password-set bob < password.txt
```

```
🗄️ SQLite 3 /app/data/db.sqlite3
Account: "Bob", uid awuser_mjh4x2v8q0c6t1r9k3w7z5ba, made on Dec 1, 2026 · 09:14 UTC
  username bob
  address bob@myapp.test, not confirmed
Password:
Password again:
The password is set
2 sessions ended
1 personal access token ended
```

Read whose account it is before you type: anyone can sign up with anyone's
address, so one that is `not confirmed`, beside a GitHub account you do not
know, is a stranger's. Ctrl-C at the prompt leaves everything as it was.

As after a reset by mail, all that the old password opened is over: the
sessions, the personal access tokens, the links and codes on their way, and
the wrong tries counted against the name. A WebSocket already open closes
within 30 seconds ([details](config.md#when-an-open-websocket-ends)). A
provider connected to the account still signs in to it. No mail is sent:
give the person the password yourself, and they change it from the profile.

The tries counted against an IP address stay: the server keeps them in
memory, out of the command's reach. A person who read "Too many requests,
please try again later" waits up to 15 minutes, or signs in from another
address ([Rate limiting](config.md#authwall_rate_limiting)).

The password follows the rules of the page
([Passwords](config.md#passwords)). Where no password signs the account in,
since passwords are off or on for the other kind of name only, the command
says so before it asks, and names the setting.

### `bin/account-remove`

Removes an account, as its owner does from the profile: for a person who
left, or a stranger's account that holds somebody's name. Taking a user out
of the [seed](config.md#authwall_seed) leaves their account as it is.

```
Usage: bin/account-remove <account> [--yes]
```

`<account>` is named as for `bin/password-set`. Alone the command names the
account, removes nothing, prints the command that removes it, and exits 1.
With `--yes` it removes it:

```sh
docker exec authwall bin/account-remove bob
docker exec authwall bin/account-remove awuser_mjh4x2v8q0c6t1r9k3w7z5ba --yes
```

The account goes with its sessions, tokens, addresses and photo, and cannot
be brought back. Its sign-in history stays, tied to no account, until its
[retention](config.md#retention) ends. No mail is sent, and what the
app behind Authwall keeps about the person is the app's to remove.

It keeps nobody out: where sign-up is open the person can make a new
account. [`AUTHWALL_DENIED_EMAILS`](config.md#access-rules) keeps an
address out, and [`AUTHWALL_SIGN_UP=off`](config.md#authwall_sign_up)
closes sign-up. While the seed still names the account, the next start makes
it again; the command says so.

From a source checkout, run both with the environment the server runs with:
they work on the database [`AUTHWALL_DB`](config.md#authwall_db) names, and
make none where there is none.
