# Changelog

## Unreleased

### Upgrading

- A theme's page with a handler or a style in its markup (`onclick="…"`,
  `style="…"`), as every page before this release has, no longer works: the
  browser leaves both out. Make the theme again from this release's page
  ([Keep the wiring](docs/themes.md#keep-the-wiring)); the start names a
  page of another release.
- A link to `/auth/google?connect=1`, or to another provider's, connects
  nothing any more: it opens the profile, whose Connect button does. Lead your
  app's own link there, to `/auth/profile`.
- On Kubernetes, give Authwall a `startupProbe` at `/auth/health` (the
  deployment guide's Health checks): a liveness probe alone kills a start
  whose migrations take longer than it waits, and the next start meets
  the same migration.
- The image carries no `npm` or `npx`: a script that ran them inside the
  container runs `node` or the scripts of `bin/` instead.
- The image listens on IPv6 too: on a network with IPv6 a container is now
  reached at its IPv6 address, from outside too where that address is
  public. A proxy there may come from an IPv6 address of its own: a list
  in `AUTHWALL_TRUST_PROXY` names that one beside the IPv4 one. A `LISTEN`
  you set stays as you set it: `LISTEN=0.0.0.0` is IPv4 alone, as before.
- A stack copied from the repository's `docker-compose.yaml` or from a
  recipe with Postgres: give its database the `db` network the new ones
  have, which only Authwall joins, so the app cannot reach it.
- A stack made from the repository's `docker-compose.yaml` or from a
  recipe with Postgres now stops at every `docker compose` command:
  "required variable DB_PASSWORD is missing a value". Its database
  password comes from `DB_PASSWORD` in `.env`: put `DB_PASSWORD=authwall`
  there to keep the stack as it was. To change the passwords, put a new
  `DB_PASSWORD` there instead, run your database's lines, then
  `docker compose up -d`:

  ```sh
  # MySQL: Authwall's user takes DB_PASSWORD; root a random one, kept nowhere
  docker compose exec mysql mysql -uroot -proot -e "ALTER USER 'authwall'@'%' IDENTIFIED BY '$(grep '^DB_PASSWORD=' .env | cut -d= -f2-)'"
  docker compose exec mysql mysql -uroot -proot -e "ALTER USER 'root'@'%' IDENTIFIED BY '$(openssl rand -hex 16)', 'root'@'localhost' IDENTIFIED BY '$(openssl rand -hex 16)'"
  # PostgreSQL: Authwall's user is its only one
  docker compose exec postgres psql -U authwall -c "ALTER USER authwall PASSWORD '$(grep '^DB_PASSWORD=' .env | cut -d= -f2-)'"
  ```

- A SQLite database made by an earlier version keeps its mode, `0644`
  under the usual umask, readable by every user of the machine: run
  `chmod 600` on it once (`data/db.sqlite3`, or the file `AUTHWALL_DB`
  names).
- A sign-in provider set up by half now stops the start. An `.env` copied
  from an earlier `.env.example` sets `AUTHWALL_GOOGLE_REDIRECT_URL` and
  `AUTHWALL_GITHUB_REDIRECT_URL` with no client id or secret: remove those
  two lines, or set the provider's other two.
- A mail key the mail service refuses, deleted there long ago perhaps,
  stops the first start of this version, naming its variable. No mail left
  with it before either. Make a new key, or unset the mail service's
  variables to run with no mail.
- So does a client ID or secret that Google, GitHub, Facebook, X or
  Discord refuses. Nobody signed in with it before either. Make a new
  secret, or unset the provider's three variables.
- A URL setting that is not an `http://` or `https://` URL now stops the
  start, naming the variable to fix: `AUTHWALL_PUBLIC_URL`,
  `AUTHWALL_UPSTREAM_URL` and each provider's `…_REDIRECT_URL`, and a
  public URL with a query or a fragment.
- An entry of `AUTHWALL_ALLOWED_DOMAINS` or `AUTHWALL_DENIED_DOMAINS`
  that is no domain name now stops the start, naming the variable and the
  entry: `@evil.test`, `*.evil.test`, `https://corp.test`, or two domains
  split by `;`. Such an entry matched no address: denied, its domain
  still signed in; allowed, it let nobody in. Write each domain alone, as
  `corp.test`, split by commas. The entries of a list in
  `config/settings.yaml` are trimmed, as the variable's are.
- `AUTHWALL_CONFIRM_EMAIL=off` now stops the start beside
  `AUTHWALL_CONFIRM_EMAIL_REQUIRED=true`, and beside an allow list with
  email sign-up or Facebook, naming what to change: set
  `AUTHWALL_CONFIRM_EMAIL` to `link`, `code` or `link_and_code`. Both
  started, and the confirmation mail went out anyway. So does `auto` with
  no mailer beside Facebook and an allow list: it started, and every
  Facebook sign-up waited for a confirmation that could never be mailed.
- With personal access tokens off, a script that still sends an old
  `awp_…` token gets `401 Personal access tokens are disabled` where its
  request went through.
- An allowed domain under a denied one, as
  `AUTHWALL_ALLOWED_DOMAINS=eng.corp.test` beside
  `AUTHWALL_DENIED_DOMAINS=corp.test`, now stops the start when the deny
  lists take away every allowed entry, naming both: `eng.corp.test by
  corp.test`. A denied domain denies the domains under it now, so nobody
  could sign in. So does an allowed address its denied one takes in
  another spelling, as `ann@googlemail.com` beside a denied
  `ann@gmail.com`. Take the entry out of the deny list, or allow the
  addresses meant in `AUTHWALL_ALLOWED_EMAILS`.
- No entry of `AUTHWALL_DENIED_EMAILS` denies one `+tag` alone any more:
  with `ann+ci@corp.test` denied, `ann@corp.test` is refused too, and
  where it is the only address allowed, the start stops, naming both. To
  let Ann in, take the entry out.
- A database Authwall cannot write now stops the start, naming what to
  fix and never a password: a SQLite file or its folder Authwall cannot
  write, a MySQL or PostgreSQL user without write grants, or a read-only
  database.
- A seed user whose password is longer than 72 bytes now stops the start,
  named by its place in the seed: give it a shorter one. Only its first 72
  bytes counted.
- A PostgreSQL database not in UTF8, LATIN1 or SQL_ASCII, now stops the
  start, naming its encoding: move it into a UTF8 one as
  [Database](docs/deployment.md#database) says.
- `bin/password-hash` refuses a password on its command line, exits 1
  and prints no hash: run it alone and type the password at its prompt,
  twice, or pipe it in, `bin/password-hash < password.txt`. In the
  image, `docker run --rm -it vbarbarosh/authwall bin/password-hash`, or
  `-i` in place of `-it` to pipe it in.
- A theme folder without `spa.html` now stops the start, naming the file:
  mount the folder that holds it over `design/public_html`.
- With a mailer on, a folder mounted over `design/emails` that lacks a
  template now stops the start, naming every file missing: copy in the
  shipped ones it lacks, those of flows you never use too. One template
  is new, `new-sign-in-from-new-browser.txt`.
- A data folder Authwall cannot write now stops the start on a line that
  names it and the fix: on Linux, make `./data/authwall` and give it to the
  image's user 1000 before the first start, as the recipes now say.
- `AUTHWALL_COOKIE_SECURE=true` with an `http://` `AUTHWALL_PUBLIC_URL`
  now stops the start, naming both: serve Authwall over HTTPS, or leave the
  cookie to its default.
- `AUTHWALL_COOKIE_DOMAIN` with a port, a scheme or a path, as
  `myapp.test:3000`, now stops the start, naming it: write the domain name
  alone, `myapp.test`. Authwall started with it and set no cookie, so
  nobody could sign in, while the health check answered 200.
- `AUTHWALL_SENTRY_DSN` set to what is not a DSN now stops the start,
  naming it: copy the DSN whole from the project's Client Keys (DSN) in
  Sentry, or leave it unset. Sentry took nothing from it, while the
  start's summary said "Sentry: enabled".
- A `retention` period of `config/settings.yaml` that is not a whole
  number of days, as `0.5` or `abc`, now stops the start, naming it: write
  whole days, `0` to keep the records forever. `0.5` kept them forever,
  and `abc` for the default, with no word.
- `AUTHWALL_COOKIE_DOMAIN` that does not hold the host of a set
  `AUTHWALL_PUBLIC_URL`, as `other.test` for `https://auth.myapp.test`,
  now stops the start, naming both: write that host or a domain above it.
  Browsers kept no cookie of it, and every sign-in answered with nobody
  signed in after.
- `AUTHWALL_RATE_LIMITING` set to `off`, `false`, `no`, or anything but
  `0`, empty or a word for on, now stops the start: write `0` to turn rate
  limiting off, or leave it unset. Such a value kept rate limiting on, the
  opposite of what it says; unset keeps it on the same way.
- A theme's `spa.html`, or with a mailer on an email template, that the
  image's user 1000 cannot read now stops the start, naming the file: make
  the files of a mounted folder readable to that user.
- A theme's `spa.html` made from an earlier page lists the 20 other
  sessions used most recently and says nothing of the rest: copy the
  shipped page's `sessions-unlisted` line, which reads
  `sessions_unlisted_count` from `/auth/status`.
- A theme's `spa.html` made from an earlier page lands a sign-up on the
  code, and the code then ends on "Email verified!", not on the page the
  sign-up came from: add `email-verify-req` and `email-verify-sent` to its
  `RETURN_VIEWS`, and post the verify request, the code and the verify
  page's add with `return_search()`, as the shipped page does.
- `bin/migrate-rollback` alone now names the migrations of the latest
  batch, rolls nothing back and exits 1: add `--yes` to roll them back,
  `bin/migrate-rollback --yes`, or `npm run migrate:rollback -- --yes`. It
  rolled back at once, on the server's own database, and on one
  `bin/migrate` made the latest batch is every migration: every table went
  with its rows.
- `AUTHWALL_UPSTREAM_URL` at Authwall's own address, where it listens or
  `AUTHWALL_PUBLIC_URL`'s origin, now stops the start, naming it: inside a
  container `localhost` is Authwall itself, so give the app's address.
- An `AUTHWALL_PUBLIC_PATHS` or `AUTHWALL_OPTIONAL_AUTH_PATHS` entry that
  can never match a request now stops the start, naming it and what to
  write: give it a leading `/`, a `*` only as a final `/*`, no query and
  no `%` codes (`/lib/*`, `/files/report 2026.pdf`).
- `AUTHWALL_COOKIE_SAMESITE=strict` with a provider sign-in on (Google,
  GitHub, Microsoft, Facebook, X or Discord) now stops the start, naming
  the providers: no provider sign-in could finish under it. Set `lax`, or
  turn the providers off.
- A provider sign-in started before the upgrade and returning after it
  answers "Invalid OAuth state" once: started again, it signs in.
- `AUTHWALL_SET_HEADERS` or `AUTHWALL_UNSET_HEADERS` naming a header that
  frames the request or carries its connection (`Content-Length`,
  `Transfer-Encoding`, `Connection`, `Keep-Alive`, `Upgrade`, `TE`,
  `Trailer`, `Proxy-Connection`, `Sec-WebSocket-*`) now stops the start,
  naming the entry's number: take the entry out.
- `AUTHWALL_SET_HEADERS` or `AUTHWALL_UNSET_HEADERS` naming `X-Auth-User`,
  as the docs' example of the second did, now stops the start, naming the
  entry's number: take the entry out.
- The app no longer gets the client-address header of a platform in front
  of Authwall (`Fastly-Client-IP`, `Fly-Client-IP`, `X-Azure-ClientIP`,
  `X-Envoy-External-Address`, `DO-Connecting-IP`, `X-AppEngine-User-IP`):
  Authwall cannot tell the platform's from one a client sent. An app
  that read one reads `X-Forwarded-For`, which Authwall sets in proxy
  mode under `AUTHWALL_TRUST_PROXY`.
- A script that read the account's sessions or tokens from
  `/auth/status` with a personal access token now gets empty lists:
  they are shown to a browser session only.
- A user or a password in `AUTHWALL_PUBLIC_URL`, or in a provider's
  `…_REDIRECT_URL`, now stops the start, naming the variable: take them
  out.
- A log search or alert on `[proxy_error]` finds nothing now: the app
  behind failing is logged as `[error_handler]` with "Upstream service
  unavailable" and its `cause`. The same for `[ws_upgrade_error]`: a
  WebSocket's upgrade failing is an `[error_handler]` line.
- `{{date}}` in a mail is in UTC and ends with `UTC`: a custom template
  that wrote a zone after it names the zone twice.
- A custom template's `{{ua}}` is now the browser as the sessions page
  names it, `Chrome on Windows`, where it was the browser's own words.
- A request's log lines start with its id, `[req_…]`, where they started
  with a group id of their own; the `[req_uid]` line that paired the two
  is gone. A search by the old group id finds a request's lines by its
  `req_` id now.
- `bin/log-summary` over a log written before the upgrade counts each
  request under the address it came from, the proxy's behind one: those
  lines do not name the client. A parser of the `[req_begin]` line finds
  `[client=…]` first in its fingerprint, before `[ip=…]`, the address the
  request came from.
- The log lines `[send_email_nothrow_error]`,
  `[complete_sign_up_email_error]`, `[complete_magic_link_request_error]`,
  `[records_prune_failed]`, `[ws_lease_error]` and
  `[avatar_temp_cleanup_error]` are `[error_handler]` lines now, with the
  error's stack: a search or an alert on the old names finds nothing.
- A gateway set up from the nginx or Caddy sidecar recipe: take the new
  one's redirect, the address Authwall names in `X-Auth-Redirect`, with
  this version. The old recipe still sends a person to sign in, and back
  to the page cut at a `&`, a `+` or a `%23`, its query dropped. The new
  one in front of an earlier Authwall redirects nowhere: nginx sends an
  empty `Location`, Caddy its placeholder.
- An `AUTHWALL_CONFIRM_EMAIL` or `AUTHWALL_MAGIC_LINK` outside its list,
  a typo, `no` or `false`, now stops the start, naming the variable and
  the values it takes: it started with the confirmation, or the sign-in
  links, turned off and a warning. `off` turns either off.
- An app behind Authwall no longer gets a cookie of its own whose name
  starts with `authwall.`, nor can it set one: that family is Authwall's now
  (`AUTHWALL_COOKIE_NAME`). Such a cookie of the app's takes another name.
- A theme made from an earlier release's page now gets one line at the
  start, `[theme_page_from_another_release]`, naming both releases: make
  the theme again from this release's `spa.html` (docs/themes.md). The
  page names its release in `<meta name="authwall-version">`; keep that
  line in the theme.
- An app behind Authwall with a Sentry of its own no longer gets
  Authwall's `Sentry-Trace` and `Baggage`: its trace starts at the app,
  where it continued Authwall's.
- A theme's `spa.html` made from an earlier page stays at the logo on an
  iPhone or iPad before iOS 13.4: make the theme again from this
  release's page, which opens from iOS 12 on.
- A theme's `spa.html` made from an earlier page confirms nothing while
  an action waits, and answers "Nothing was confirmed: another action is
  now waiting, check what it is before you confirm". Post
  `confirmation_uid`, the `uid` of the status answer's `confirmation`,
  with the password or the code, and add it to the "Sign in again"
  links, as the shipped page's `render_confirm` and `confirm_submit` do.
  Draw the confirm view as it opens, as its `showView` does: a password
  typed before the next status answer names what waits is refused.
- A theme's `spa.html` made from an earlier page reads every refused post
  as "The request did not go through (HTTP 400), try again", with the
  refusal's status, and asks nothing about an account that would be
  removed: a post of the page is now answered with its refusal,
  `{"error": …, "ask_not_mine": …}` and its status, where it was
  answered `{"next": …}` and the refusal was kept for `/auth/status`.
  Copy the shipped page's `post_and_status`, `answer_from_response` and
  the three `http_post_…` helpers.
- A theme's `spa.html` made from an earlier page shows the new ask
  about an account that would be removed with no "Start a new account"
  on the code page and on the sign-in page; on the page of the link its
  buttons read "Sign in to confirm" and "Not my account". Nothing is
  removed unasked there either. Copy the shipped page's `mc-not-mine`
  and `si-not-mine` buttons, `submit_magic_code`, the `ask` words of the
  magic link in `LINKS`, and the lines that read `ask_not_mine`.
  The same ask after a connect and on the link of an email change shows
  there with no "Connect anyway" and no "Change anyway": copy the
  `p-not-mine` button, the `ask` word of the email change in `LINKS`,
  and the `not_mine` lines of `refresh_link_view`.
- A theme's `spa.html` made from an earlier page still says what a link's
  `?email=` says, and "Email updated" to whoever opens that page's
  address. Copy the shipped page's lines from `OUTCOME_VIEWS` to
  `render_told`, `navigate_after`, `show_magic_code`, `link_answer_read`,
  and the lines that call them.
- A theme's `spa.html` made from an earlier page still offers the
  password where only the mailed code connects an account, and is
  answered so. Copy `can_use_password` and `ways` of the shipped
  `render_confirm`.
- A theme's `spa.html` made from an earlier page does not say which
  address its Remove button stands by: an account with two is told to
  reload the page, and keeps both. Copy the shipped page's
  `handle_email_remove`, the Remove button that calls it, `fields` of
  `handle_disconnect` and `email_remove` of `OWNER_ACTIONS`.
- A username or an address is one name in both Unicode spellings of its
  accents, and the first start gives the ones stored before one spelling.
  Where two accounts hold one name in two, both stay, each signing in with
  its own, and the log names them: `[unicode_spelling_kept] user_uid=…
  username="José" user_uid_same_name=…`. Look who made the second one.
- A database the test suites made, which holds their
  `test_database_mark` table, now stops the start: their next run
  empties it, and an e2e run leaves accounts with known passwords in
  it. Name an empty database in `AUTHWALL_DB`.
- The test suites stop at once where `NODE_ENV` is `production`, before
  they read a setting: "Tests do not run where NODE_ENV=production:
  unset it to run them." On a production host with `AUTHWALL_DB`
  exported, a run took the empty database of an install not yet
  started as its own, and Authwall then refused to start on it.

### Security

- Authwall's pages run their own script and style alone. Each view is sent
  with a nonce for the two, and its `Content-Security-Policy` lets nothing
  else run: markup that got into a page past the escaping would have run its
  `onclick="…"`, for the policy had `'unsafe-inline'`. No way past the
  escaping is known. `/auth/spa.html`, the page's file, is no address of its
  own any more.
- A provider account is connected from the profile alone: its Connect button
  posts to `/auth/<provider>/connect` with the page's CSRF token. A plain link
  started a connect, so one on another site sent whoever was signed in to the
  provider, and the account that came back was linked where it had their
  primary address. Any other address mailed them a code they had not asked
  for, and took the place of the confirmation they had open. Such a link opens
  the profile now, which says that nothing was connected.
- An address in `AUTHWALL_DENIED_EMAILS` is denied in both Unicode spellings
  of its accents. `zoë@corp.test`, denied with its `ë` as one character,
  signed in once it was typed as an `e` and its mark. An allowed address or
  domain is let in by both too.
- On MySQL and PostgreSQL too, a failing query's error carries no value.
  MySQL quotes the one a unique index refused, an address, a username or
  a provider's id, and the log and Sentry got it, Sentry's traces too. A
  start that a query stopped printed all: on MySQL the query with its
  values, a seed user's password hash among them, on PostgreSQL the row.
- A request that loops back to Authwall is answered `508 Loop Detected:
  AUTHWALL_UPSTREAM_URL points at Authwall itself`, naming the setting
  only: the answer printed its value to the visitor, and its log line
  too, a password the URL held included. Sentry hears of it.
- Password sign-in takes 10 passwords an hour for a name, from any
  address: the eleventh is refused uncompared, the right one too, with
  "Too many requests, please try again later". Only each address was
  limited, so a thousand addresses could try 40,000 passwords an hour on
  one account. A name no account holds is answered the same; a right
  password, a reset or a change gives the tries back. The count is kept
  in the database's new `password_tries` table: a password sent while ten
  are still being compared waits for them, up to 10 seconds, and is
  refused once ten have failed. The count holds with
  `AUTHWALL_RATE_LIMITING=0`, and a refused try is logged as
  `[password_try_refused]`.
- A browser that signed in to an account before keeps signing in while
  others' guesses hold its names: every sign-in leaves the browser the
  cookie `authwall.sid.mark`, kept 400 days and through a sign-out, and
  the limit of passwords per name and the address's budget of sign-in
  codes never refuse it; its password or code is checked all the same.
  A stranger's ten wrong codes for an address held its owner's own
  browsers for an hour. A new password ends the marks of the account's
  other browsers. The database keeps the tokens' hashes in the new
  `browser_marks` table.
- A sign-in from a browser new to the account mails its owner "Was this
  you?", with the link that sets a new password, in place of the everyday
  "New sign-in to your account". Every sign-in mailed the same letter, so
  a stranger's was one more among the owner's own. After the upgrade each
  account's first sign-in has the everyday letter, and each of its other
  browsers is asked about once
  ([Sign-in from a new browser](docs/security.md#sign-in-from-a-new-browser)).
- Back within Authwall's pages shows no new access token and no typed
  password again. A view left was only hidden: a token its page had
  called told once, and the password of a sign-up that waits for its
  mail, stood there for whoever pressed Back at an unlocked computer, and
  the token worked on after its owner signed out. A sign-out and an
  account's removal load the sign-in page anew now: the one they were
  asked on kept the account's name, its addresses and its devices.
- `AUTHWALL_UNSET_HEADERS` removes a client's header in any spelling:
  `Remote-User` removes `Remote_User` too, over HTTP and WebSockets.
  `AUTHWALL_SET_HEADERS` replaces a client's `X_Team` like `X-Team`.
  Only the dash spelling was compared,
  so a client still handed the app a header the operator removed:
  PHP and Apache read the two spellings as one.
- Every answer of `/auth/sidecar` says `Cache-Control: no-store`, so a
  cache in front of it never keeps a decision, with the user it names, for
  another request. It said nothing, where `/auth/status` said `no-store`.
- With `AUTHWALL_CONFIRM_EMAIL=code` the confirmation link is refused,
  "Email verification link is disabled", and the code from the same mail
  still confirms. The link confirmed the address in any mode, though code
  mode mails none: a mail template that prints `{{link}}` anyway, or a
  link read anywhere else, confirmed it all the same. The magic link
  refuses its link in code mode already.
- The image no longer carries the base image's `npm`, which Authwall never
  started and whose own packages held every high finding of an image scan,
  and its Alpine packages are brought to their fixed versions.
- The program files of the image belong to root, and its user (`node`,
  1000) writes `/app/data` alone. They were the user's own: a process
  taken over could rewrite the code it runs, the settings file and
  every installed package. A container runs with a read-only root file
  system too (`--read-only`), `/app/data` on a writable volume, where
  SQLite now makes its temporary files. `bin/self-check` fails on an
  image whose user can write anything else under `/app`, and starts
  one with a read-only root. A SQLite file Authwall cannot make, in a
  folder that is read-only, another user's or not there, stops the
  start on a line that names `AUTHWALL_DB` and the file, where Node's
  own error named no setting. In the image that is a file outside
  `/app/data`, as `AUTHWALL_DB=sqlite://side.sqlite3` names one in
  `/app`: such a file stayed in the container and went with it. Name
  one under `data/`, or in a folder mounted for it. A derived image
  whose `RUN` changes a file under `/app` runs it as `USER root`, and
  ends with `USER node`.
- A Facebook sign-in keeps its address apart, in
  `user_identities.provider_unconfirmed_emails`: `provider_emails` holds
  only what a provider confirmed. Facebook never says it confirmed an
  address, and the code took the one list for confirmed ones. Who is let in
  stays as it was, and a migration moves the Facebook rows.
- The repository's `docker-compose.yaml` and the recipes with Postgres put
  the database on a network of its own, which only Authwall joins. The app
  behind Authwall shared its network, and could reach the database with
  the password every copy of the file holds.
- The repository's `docker-compose.yaml` and the recipes with Postgres
  give each stack a database password of its own, `DB_PASSWORD` from
  `.env`, and MySQL's root a random one. Every copy of the file held
  `authwall` for Authwall's user and `root` for root, who could sign in
  from any host: a service added to the database's network, or its port
  published, let in whoever had read the file.
- The recipes and the examples of a seed hold no password that works. A
  recipe makes the first password itself and keeps it in `seed.env`, the
  full stack takes `ADMIN_PASSWORD` from `.env` and does not start without
  it, and a `users.csv` with the example's placeholders stops the start.
  They seeded `admin:change-me`, and `alice` and `bob` with their passwords
  written below: whoever had read the docs could sign in to an instance
  started from one, until the person changed the password.
- A wrong `AUTHWALL_SET_HEADERS` entry stops the start with its number and
  the form expected, `entry 2 must contain "=": Header-Name=value`, and
  prints no part of it. The error quoted the whole entry, the upstream's
  credential in it, at every restart into the collected log: a credential
  in such a log is rotated.
- A wrong password takes as long for an account made before
  `AUTHWALL_BCRYPT_ROUNDS` was raised as for a name with no account: its
  hash, which keeps the cost it was made at, is compared beside a
  stand-in made at today's cost. Alone it answered sixteen times faster
  after a raise from 8 to 12, 14 ms against 188 ms, and told by time
  which names have an account from before.
- A new SQLite database is made readable by its owner only, by the first
  start and by `bin/migrate` alike. SQLite made it with the umask, `0644`
  under the usual `022`, so anyone on the machine could copy every
  password hash and address in it.
- A new password longer than the 72 bytes bcrypt reads is refused
  wherever one is set, sign-up, reset, the change-password page and the
  profile: "Password must be at most 72 characters, fewer with accented
  letters, other alphabets or emoji". bcrypt dropped the rest without a
  word: an 80-letter password was kept as its first 72 letters, and any
  password that began with them signed in. `bin/password-hash` refuses
  one too, and so does a seed user. A longer password set before still
  signs in.
- A JSON `AUTHWALL_SEED` that does not parse stops the start with
  `AUTHWALL_SEED: not valid JSON`, and prints no part of it. Node printed
  the line it failed on, the whole seed with every password, at every
  restart into the collected log.
- Requests that never finish their body no longer hold up everyone else:
  the proxy keeps its own pool of upstream sockets, with no cap. It shared
  the library's pool of 256, so 256 such requests to a public path, from
  anyone, left every other proxied request without an answer while they
  lasted.
- Behind the nginx sidecar example and the nginx recipe, the app no longer
  receives Authwall's session cookie when the browser sends it twice:
  `/auth/sidecar` refuses such a request, on a public path too. nginx's
  pattern removed one copy, so a script of the app could plant a second
  `authwall.sid` for a public path and read the real, HttpOnly one from
  the request the app then received.
- A page asked with the session cookie sent twice is opened again only at
  an address of Authwall's own origin. `//evil.test/x`, a path to Authwall
  and another host to a browser, sent the person to that host, by a link
  to Authwall's own origin; it is now refused with the `400` other such
  requests get.
- A sign-in provider with one or two of its three variables set, such as a
  client secret left out, refuses to start and names the missing ones. It
  was switched off with a warning, and with `AUTHWALL_FLOWS` unset the
  password form and its open sign-up came up in its place: a Google-only
  instance started without its secret let anyone sign up with a username.
- "Sign in again with a provider" confirms it is you only for an account
  with no password; one with a password confirms with it. Where the
  browser was still signed in to Google, GitHub, Discord or X, one click
  there confirmed anyone at the browser, who could then create a token,
  remove an address or remove the account. Microsoft and Facebook are now
  asked for a new sign-in at a confirmation, and account removal no longer
  counts a provider as a second way beside a password.
- Five wrong answers to "confirm it is you", or wrong current passwords at
  the password change and profile forms, now hold however many arrive at
  once. The budget was read before the answer was compared and written
  after, so a held session that sent 40 passwords at the same moment had
  all 40 compared, and a right one among them was accepted.
- The ten wrong codes an address gets per hour stay counted whatever the
  guessing account does: a new code, a removed and re-added address, a
  removed account or a new sign-up. They were counted on the codes still
  unused, so each of those brought ten new guesses, and a right guess at
  an address nobody reads confirmed it. A sign-up with an address another
  sign-up mailed now waits out the resend cooldown, as a resend does.
- A stranger who asks for a sign-in code at someone's address every minute
  no longer keeps its owner from ever holding one. A browser that asks
  within the minute of the address's mail is mailed nothing and is given
  that mail's code, with five tries of its own, so a stranger's wrong
  guesses spend none of the owner's; once the code signs in, it is spent in
  every browser, and the mail's link with it. The code went to the browser
  that asked first, and under `AUTHWALL_MAGIC_LINK=code` the mail has no
  link to fall back on.
- An account that keeps no address of its own, signed in with Google,
  GitHub or another provider, is refused at every door once the email
  access rules drop it: the addresses the provider vouched for at its last
  sign-in are kept and judged for its sessions, tokens and WebSockets, as
  its sign-in was. Its session and tokens went on while a fresh sign-in
  was refused: an address removed in the profile, or none given by the
  provider. Under email access rules, such an account signs in with its
  provider once after this upgrade before its sessions and tokens work
  again.
- No image carries `GET /auth/dev` any more, a handler that answered
  every user, session, identity, reset token and magic link with no
  sign-in asked: it was kept off by a commented-out line alone, one
  edit from answering anyone. A route table of `src/routes/` that the
  app does not mount now fails the tests.
- Adding an address asks "confirm it is you" first, as removing one does:
  the password, or a fresh sign-in with a linked provider. A signed-in
  session alone added one to an account with no confirmed address (a
  username, a pending address, a provider that gave none); the code went
  to that address, it became the primary, and a password reset to it took
  the account. A user held at the verify step still fixes a typo without
  asking, within ten minutes of signing in.
- An address added with a typo no longer gives the account away. On an account
  with a username and a password and nothing else, the confirmation link
  opened in any other browser handed the account over, as it does a sign-up:
  the owner's password stopped working, and whoever reads that mailbox was in
  the app as them. The link now asks to sign in to the account first, as it
  did beside a linked provider, and *Not my account* takes the address off it.
  So does the owner's own link, opened on a phone that is not signed in.
- A request carrying `Expect: 100-continue`, as curl and .NET send with a
  large body, reaches the app exactly as the same request without it. It
  skipped every header rule: the app got no `X-Auth-User`, but Authwall's
  live session cookie, the client's `X-Forwarded-*`, and the client's own
  values for the headers `AUTHWALL_SET_HEADERS` pins and
  `AUTHWALL_UNSET_HEADERS` drops. On a WebSocket upgrade it failed, and an
  upstream that was down then ended the process.
- `bin/log-summary` counts a request under the address Authwall took as
  the client, under `AUTHWALL_TRUST_PROXY`, which each request's
  `[req_begin]` line now names as `client=`. It took the first address of
  the request's `X-Forwarded-For`, or its `X-Real-IP`, which a client
  writes itself: a client filed its requests under any address it chose,
  another person's too, and a summary read for an attack named the wrong
  one.
- Authwall deletes what it no longer needs: sessions, sign-in links and
  codes, and access tokens a day after they expire, are used or are
  revoked; the sign-in history, with its IPs, browsers and addresses, and
  the daily log files after a year. It kept all of them forever.
  `retention` in `config/settings.yaml` sets both; 0 keeps that kind forever.
- Every session ends once, at this upgrade, and everyone signs in again:
  1.17 renamed the cookie but kept the sessions, so an old `connect.sid`
  value, sent back as `authwall.sid`, still signed in, and an app behind
  the nginx or Caddy sidecar was still sent that value.
- A seed entry whose addresses, or whose username and an address, are held
  by two accounts changes nothing. It gave one of them the entry's other
  identities: a new address, the username, and an address a third account
  held unconfirmed. The log says `seed_user_owners_differ`, with the entry's
  place in the seed and the account that holds each identity.
- `bin/password-hash` reads the password from stdin, typed twice at a
  prompt that shows nothing or piped in, and refuses one on its command
  line: there `ps` showed it to every user of the machine while bcrypt
  ran, and the shell's history kept it.
- While an email access rule stands, an account with nothing that could
  meet it, a username and a password and no confirmed address, is refused
  wherever its sign-in is: its session, its personal access tokens and its
  WebSockets. Its sign-in by username was refused, but what it already
  held went on. Nothing is deleted: once the rule is lifted, the same
  session and tokens work again.
- A sign-in's `return` that a browser would read as another site lands on
  `/`, as a return to another site does: a path with a tab or a line
  break, which a browser drops, so that `/<tab>/evil.test` is
  `//evil.test` to it. The page followed it there after the sign-in.
- A wrong current password at the password change and profile forms counts
  among the five wrong answers to "confirm it is you" in 15 minutes; after
  the fifth, those forms refuse the right one too until the 15 minutes
  pass. They compared it with no limit, so a session left signed in could
  try a list of passwords there.
- A confirmation to connect a provider covers the provider account it
  named: a browser that comes back from the provider signed in to another
  account is asked again, and nothing is linked. Whichever account came
  back was linked on the owner's confirmation.
- Connecting a provider account that does not give the account's primary
  address takes the code mailed to that address: the password no longer
  confirms it. Someone who had found out the password could connect an
  account of their own, and went on signing in with it after the owner
  reset the password, as the mail about the connect said to. That mail
  now says to disconnect the account first. One connected before stays:
  where a password leaked, look through the connected accounts on the
  profile. With no mailer, or no primary address, the password confirms
  as before.
- Removing an account that confirms in two ways counts each for ten
  minutes from when it was given: a password given eleven minutes before
  the code is asked for again. The ten minutes ran from the later of the
  two, so a password given long before still counted.
- A confirmation is spent once when its form arrives twice at the same
  moment, as a double click sends it: one token is created, and the other
  request is asked to confirm again. Both went through on one
  confirmation.
- A request that fails is sent back only to a page of Authwall's own:
  `POST //evil.test/auth/sign-in`, failing, was sent to
  `//evil.test/auth/sign-in`, another site, for the handler read the
  path from the raw target, where `//evil.test` is a host. Any request
  outside `/auth` that fails, a script's token or a page of the app, is
  answered `500` with its id where it was made: it was sent to the
  sign-in page with a session made for it, a cookie and a row.
- A link to a page of Authwall's own carries no words of its sender's.
  "Check your email" and the page of the code showed whatever the link's
  `?email=` said, "your account is locked, call …" on the real site.
  `?email=` fills the field of a form now, and only with an address.
- An error page shows no stack, whatever `NODE_ENV` is: a 500 in plain
  text, "An error occurred" with the request's uid, the stack in the log.
  With no `NODE_ENV`, as a checkout runs, a fault on the sign-in page, or
  in saving the session while answering an error, showed Express's own
  page: the stack, Authwall's file paths, and the SQL statement.
- An app behind Authwall can no longer set Authwall's session cookie: its
  answers lose every `Set-Cookie` the browser would send back as
  `authwall.sid`, whatever its `Path` or `Domain`, a WebSocket's too, and
  the log says `upstream_session_cookie_dropped`. The app's other cookies
  pass. One answer of an app page could put someone else's session in the
  user's browser, so what they typed went into that account, or sign them
  out. Behind the sidecar examples the app's answer never passes Authwall:
  there the app must not set that cookie.
- A password reset is answered before its link is made and mailed, the
  same at once for every address: an address with an account waited for
  its mail, 305 ms against 4 ms with a mail service of 300 ms, and a mail
  that failed answered "An error occurred" where an address with none read
  the notice. Either told which addresses have an account. A failed mail
  is in the log and in Sentry, and holds no wait.
- The verification email is sent again five times an hour per client IP, as
  every other email Authwall sends on request; the sixth reads "Too many
  requests, please try again later". It had the minute between two emails
  alone, so someone who signed up with another person's address could mail
  it about 60 times an hour, all day (AW-215).
- A password reset is mailed to an address at most once a minute, whoever
  asks and from however many IP addresses; asked again within it, nothing
  is sent, the link sent still works, and the notice reads as for an
  address nobody holds. Each request mailed a new link, so anyone who
  knew the address could fill its mailbox.
- An email asked for several times at the same moment goes out once: a
  confirmation email, a code to confirm it is you, an email change, a
  sign-in email. The wait of a minute was read first and the ask written
  down after its code was hashed, a quarter of a second later, and each ask
  in between was mailed. "Send a new code" pressed three times sent three
  codes, of which one worked, and a script at Resend had 13 letters a
  minute sent to an address it had signed up with, its own or not (AW-214).
- With personal access tokens off, Authwall's own token never reaches the
  app: a request carrying `Bearer awp_…` is answered 401 over HTTP, as a
  WebSocket already was. It went through to the app, which could keep it,
  and it worked again once tokens were turned back on.
- A denied address is denied with its `+tag` variants at any domain: with
  `bad@corp.test` denied, `bad+1@corp.test` is refused at sign-up,
  sign-in, a magic link and a provider sign-in, and a session holding it
  is turned away. An address denied with a tag, `bad+work@corp.test`,
  denies the same mailbox: `bad@corp.test` and every tag of it. Only
  Gmail's tags were seen through, so a denied person got back in with
  another tag on the same mailbox, or with none. People who share one
  mailbox by its tags are denied together. Allow lists stay exact.
- A denied domain denies the domains under it: with `evil.test` denied,
  `eve@mail.evil.test` is refused at sign-up, sign-in, a magic link and a
  provider sign-in, and a session holding it is turned away. A denied
  address or domain is denied in its other spellings too: with a final
  dot (`bad@corp.test.`), in Unicode or punycode, and `googlemail.com`
  for `gmail.com`, Gmail's dots and `+tag` seen through there as well.
  Each let a denied person back in with another address of the same
  mailbox or domain. Allow lists stay exact and stored addresses are
  unchanged: to keep one address under a denied domain, allow it.
- After a sign-out, and once an account is removed, Back shows the sign-in
  page: the answer says `Clear-Site-Data: "cache"`, so the browser drops its
  copies of the site's pages. On a shared computer the next person pressed
  Back and read the app's page from the browser's history. Over `https://`
  only, and for the host that answered. Chrome holds the sign-out until its
  cache is cleared, about a second when it is full.
- Back from the app, after a sign-in or a sign-up, shows no form with the
  password still in it. A browser keeps the page it leaves, whole, for some
  minutes, and whoever pressed Back at an unlocked computer had the password:
  "Confirm it is you" asks for it before an account changes hands. Every
  page of Authwall's says `Cache-Control: no-store` now, so Back asks for it
  again and takes someone signed in on to where they were going. A page is
  downloaded at each visit, 190 KB before compression, where the browser
  asked whether its copy was still good.
- A password change or reset ends a sign-in caught in the middle too: one
  that read the old password before the change committed, and saved its
  session after it, stayed signed in with the old password, 1 to 10 of 60
  such sign-ins by engine. Such a sign-in is now told "The password
  changed meanwhile: sign in again". A sign-in that fails midway, as on a
  MySQL deadlock, leaves no session signed in.
- A file of a mounted theme, templates or uploads folder is used only when
  its real path lies inside the folder. A link that led out of it was
  followed: a page or an upload answered with the file it reached, and a
  template was mailed as it was, so a folder made elsewhere could publish
  any file the image's user can read, the root secret among them, or mail
  it to whoever signed up. Such a page or upload now answers as a missing
  file; such a `spa.html` or template stops the start, naming it, and one
  made after the start is never mailed.
- An empty `LISTEN`, as an env file's `LISTEN=` passes, binds the default:
  127.0.0.1 from source, and the image's `::` in the image. It bound
  every interface, IPv4 and IPv6, and from source opened Authwall to the
  network past the proxy in front of it.
- A header setting can no longer frame a request: a static
  `Content-Length` let a client's body reach the app as a request of its
  own, with any `X-Auth-User` it carried. Such entries stop the start.
- A header setting can no longer say who is signed in: `X-Auth-User=admin`
  in `AUTHWALL_SET_HEADERS` told the app every visitor was `admin`, on a
  public page too, and `X-Auth-User` in `AUTHWALL_UNSET_HEADERS`, the
  docs' own example, told it nobody was. Both stop the start.
- The app no longer gets a client's `Client-IP`, `X-Forwarded`,
  `Forwarded-For`, `X-Originating-IP`, `X-Remote-IP`, `X-Remote-Addr`,
  `X-Original-Forwarded-For`, `Proxy-Client-IP`, `WL-Proxy-Client-IP`,
  `Fastly-Client-IP`, `Fly-Client-IP`, `X-Azure-ClientIP`,
  `X-Envoy-External-Address`, `DO-Connecting-IP`, `X-AppEngine-User-IP`,
  `CF-Pseudo-IPv4`, `X-HTTP-Host-Override` or `X-Original-URI`, behind
  Authwall in either mode, over HTTP and WebSockets, nor behind the nginx
  and Caddy sidecar examples and the nginx recipe. Rails takes
  `Client-IP` as the client's address where no `X-Forwarded-For` comes,
  as in direct mode, and request-ip, django-ipware and the Java servlet
  snippets read the others: a client named its own address.
- A file of a theme folder never answers for one of Authwall's own
  addresses: a `sidecar.html` in it answered `/auth/sidecar` with 200 for
  everyone, so nginx's `auth_request` let every request through, and a
  `status.html`, `profile.html` or `sign-out.html` took their routes'
  place too. Every address Authwall answers itself now always does.
- `GET /auth/status` asked with a personal access token answers who it
  is, its user and addresses, with `sessions` and
  `personal_access_tokens` empty. It listed every browser session of the
  account, with its IP and browser, and every token, with its label and
  last use: a leaked token told where and on what its owner signs in,
  and named the owner's other tokens. A browser session sees both as
  before.
- A session keeps the browser's name in its first 512 characters, and a
  personal access token's last use keeps its address in 45 and its
  browser in 512, as their columns hold. They kept whatever the client
  sent: on MySQL and PostgreSQL a longer one failed, and such a browser
  could not sign in, nor such a token get in once its last use was due.
- An IPv4-mapped address written in hex, as `::ffff:c633:6442` for
  198.51.100.66, or with all its groups, is counted as its IPv4 by every
  limit and shown so on the sessions page. Only `::ffff:198.51.100.66`
  was: every IPv4 client so written shared one count, so one client's
  wrong passwords stopped them all, and the sessions page showed
  `c633:6442`.
- Strangers' sessions stop at 1,000,000: every minute, the ones unused
  the longest go, whatever the retention says, and the log says
  `sessions_anonymous_trimmed`. Each `/auth/status` read with no cookie,
  each provider sign-in started and each post refused for its token kept
  a row for two days, and forever with `ended_days: 0`, so one address,
  rate limiting on or off, filled 34–56 GB of disk in two days. A post
  refused before its browser has a session, which asks to be told its
  refusal as the pages' own do, writes none.
- Each per-IP limit holds at most 10,000 clients and forgets the one
  counted least recently first. A count was kept for every address that
  ever asked, for the whole window, so a flood from many addresses grew the
  memory without bound: 300,000 of them held 30 to 39 MiB a limit.
- A user or a password in `AUTHWALL_PUBLIC_URL`, or in a provider's
  `…_REDIRECT_URL`, stops the start, as a query and a fragment do. The
  start took them, and every mailed link carried them to its reader, as
  `https://ann:S3CRET@auth.example.com/auth/password-reset/confirm?token=…`;
  a redirect URL took them to the provider and through every user's
  browser.
- `/auth/sidecar` never answers a check that failed with a `2xx`. A
  client that sent `X-Authwall-Landing: ask`, the header the sign-in
  page sends with its posts, turned the redirect of a check that failed,
  as on a database gone for a moment, into `200`, and nginx or Caddy let
  its request through to the app, with no `X-Auth-User`. The header now
  works for posts only.
- `/auth/sidecar` takes two copies of `X-Original-URI` or
  `X-Forwarded-Uri` as two path headers: naming two paths, they leave
  the path unknown and the request protected. Behind a gateway that adds
  its path header to the client's copy (Apache's `RequestHeader add`,
  HAProxy's `add-header`), Node joined the two into one path,
  `/lib/app.js, /private/x`, public by its start, and the gateway let an
  anonymous request for `/private/x` through. The nginx and Caddy
  examples set their header, and were not affected.
- With Sentry on, no request Authwall sends carries Sentry's
  `Sentry-Trace` and `Baggage`. The app behind, every sign-in provider
  and the mail service received both with each request, and read in
  them Authwall's version, its Sentry environment and the public key of
  its DSN.
- With Sentry's tracing on, `AUTHWALL_SENTRY_TRACES_SAMPLE_RATE` alone
  decides which requests are traced. A request decided it for itself:
  a `Sentry-Trace` ending in `-1`, or a `Baggage` naming a sample rate
  or a sample number of the sender's, had it traced whatever the rate,
  13 spans a request to Sentry, and a `Sentry-Trace` ending in `-0`
  kept it out at rate 1. A request that is traced still joins the trace
  its header names.
- A password, a code or a sign-in again with a provider confirms the
  action the page shows above it, and no other. The session keeps one
  waiting action, and the proof counted for whatever it held when the
  proof arrived: someone holding a copy of a session cookie, or a second
  tab, put another action there while the owner typed, and the password
  approved a personal access token or the removal of the account. Now
  nothing is confirmed, and the page shows the action that waits. An
  action waits ten minutes, where it waited as long as the session
  lived, and a mailed code confirms only in the browser that asked for
  it, where it confirmed any browser signed in to the account.
- The mail with a code to confirm it is you names the action: "asked to
  connect a GitHub account", "asked to create a personal access token".
  Every one said "asked to confirm it is you", so someone whose session was
  in other hands could not tell what was done there. The code confirms that
  action alone: another one asked for within the same minute takes a new
  code once the minute is over. A customized `confirm-code.txt` names the
  action with `{{action}}`.
- A confirmation to add or change an address, or to set a first
  password, covers that address or that password. It covered any request
  of its kind, so someone holding a copy of a session cookie waited for
  the owner to confirm, then sent another address or password first. The
  confirm page names the address that waits, as "Adding ann@example.com
  needs the owner".
- An address nobody confirmed within the confirmation window leaves
  its account only in the step that gives it to the next one. A sign-up
  refused for a username somebody has, an added address still waiting
  for its confirmation and a requested email change had each taken it
  off the first account already: the address belonged to nobody, and an
  account with no other way in could not sign in again.
- Where a confirmed email is not required, an address stays with the
  account that signed up with it: a sign-up with it reads "Email already
  exists", an added address or an email change to it "Email already
  registered". It moves only to someone who proves the mailbox, by a
  magic link or a provider that vouches for it. Fifteen minutes after a
  sign-up anyone who signed up with the same address took it, and the
  first account could not sign in again.
- A sign-up asks the access rules before it looks its address up: an
  address outside the allowed domains read "Email already exists" when
  an account held it and "Email domain is not allowed" when none did,
  so a sign-up told which such addresses have an account. Both read
  "Email domain is not allowed" now.
- An account that a moved address leaves with no username, no provider
  and no address is removed in the same step, its sessions, tokens and
  picture with it; the auth log records `account_removed` with its uid
  and the reason `no_identity_left`. It stayed as a row nobody could
  sign in to, the browser left open on it still signed in.
- A confirmation is spent by the browser that gave it. A copy of the
  session cookie could wait for the owner to confirm creating a token
  and create one first: a confirmation covered its action, whoever sent
  it. A browser now gets a key of its own when it signs in, and with
  each proof that it is the owner: the cookie `authwall.sid.browser`,
  which goes to Authwall's own pages on that host alone, never to
  another host of `AUTHWALL_COOKIE_DOMAIN`. A request without it finds
  no confirmation and is asked to confirm; so is a browser at another
  host of the cookie's domain, which has the key from then on. A held
  account's first address takes the browser that signed in.
- A provider is not disconnected and an address is not removed when
  nothing that remains could sign the owner in under the flows that are
  on. An identity whose flow is off counted as a way in: with Google
  the only flow, an account that disconnected Google kept its address
  and could not sign in again.
- A provider's return is taken only with the state Authwall gave that
  provider. With a sign-in by GitHub started in one tab and by Google in
  another, GitHub's return was taken with Google's state: GitHub's
  account was signed in, or connected to the profile, and the Google
  sign-in failed at its own return.
- A provider's name for a new account is kept as a profile keeps a name:
  without control characters, in at most 100 characters, and none when it
  is blank; a picture address longer than 500 characters is not kept. A
  name's line breaks reached the welcome's greeting, and on MySQL and
  PostgreSQL a longer name or picture address failed the sign-up.
- A password reset, a password change and a change or removal of the
  address end every magic link to an address of the account and every
  code mailed to confirm it is the owner, as they end reset, change and
  verification links. A magic link mailed before a reset signed in
  after it, and a code mailed to an address removed since still
  confirmed for the browser that had asked.
- A confirmation link hands nothing over once its address is confirmed:
  it asks to sign in first. The first mail's link, opened elsewhere
  after the address was confirmed with a newer mail's code, took the
  account: its password and sessions were gone.
- An email change spends its link only if nothing ended it since the
  click: a link ended a moment before still changed the address.
- The mail services get the recipient's address and name apart. Amazon
  SES was handed what followed the first `<` of "name <address>": for a
  name such as `Ann <3`, `3" <ann@corp.test` as the address. A name with
  a backslash went to Resend unescaped, so the quotes closed early and
  the rest of the name read as a mailbox of its own, named first. A name
  holding any of `()<>[]:;@\,."` is now quoted, its backslashes and
  quotes escaped, and stripped of control characters.
- The account's display name goes only to an address the account
  confirmed. A confirmation, an email change request, a notice of a change
  away from an unconfirmed address and a Facebook welcome to an address
  nobody confirmed open "Hi," with no name beside the address, as a magic
  link already did: the name is whoever made the account's words, and
  greeted a stranger's mailbox from Authwall's address. A notice of a
  sign-in, a password change or an email change names the browser as the
  sessions page does, "Chrome on Windows", where it carried the browser's
  own words: a browser that named itself in a sentence saying the sign-in
  was Authwall's own check had that sentence mailed to the account's
  owner.
- A variable that `config/settings.yaml` does not read stops the start.
  With a settings file kept from an older version, `AUTHWALL_SIGN_UP=0`
  changed nothing and registration stayed open; `AUTHWALL_COOKIE_NAME`
  and `AUTHWALL_SEED_FILE` were dropped the same way. A file whose line
  was replaced by a value is refused as well while the variable is set:
  put the line back, or unset the variable.
- A compact `AUTHWALL_SEED` entry of more than three fields, or with
  no `:`, stops the start, named by its place and never quoted. A
  password with `:` in it was cut there: the user was created with its
  first part as the password, and its rest was read as the addresses;
  an address after a `;` became a user of its own. Such a password goes
  in the JSON format.
- `AUTHWALL_SEED_FILE` takes only the bcrypt hashes the sign-in can
  check, `$2a$` or `$2b$` with a cost of 04 to 31. A `$2y$` hash, or one
  of another cost, made an account no password signed in to.
- The sidecar examples and the nginx recipe pass no upgrade on, and
  drop before the app the headers Authwall's proxy drops by name.
  Through the Caddy example a WebSocket opened for a page of any origin
  and outlived a sign-out; after an upgrade to `h2c` the app read
  requests no gateway had seen; and a client naming `X-Auth-User` in
  `Connection` took it off its request. Both examples passed the app a
  client's `Forwarded`, `X-Original-URL` and `X-Client-IP`. Caddy drops
  a client's other `X-Auth-…` headers too; nginx cannot drop by a
  prefix. The nginx example names the lines that keep each client's own
  address behind a TLS terminator.
- Behind the Caddy sidecar example the app gets no `X-Forwarded-…` header
  of a client's, as behind Authwall's proxy; behind the nginx example and
  the nginx recipe none of the names an app or another gateway uses for
  the client, the path or the user, as `X-Forwarded-Prefix`,
  `X-Forwarded-User` or `X-Auth-Request-Email`. Each reached the app as
  the client wrote it: an app that takes its user from oauth2-proxy's
  headers took the user a client named. A config copied from them takes
  the new lines.
- The docs say what a WebSocket needs: a session or a token on every
  path, public and optional ones too, which admit guests over HTTP only;
  and every WebSocket carries `X-Auth-User`, on a public path too. They
  said a public path never receives `X-Auth-User`, and an app that took
  them at their word read a signed-in socket there as a guest's.
- A start refused for `AUTHWALL_UPSTREAM_URL` at Authwall's own address
  names the URL by its origin alone, and a wrong
  `AUTHWALL_UNSET_HEADERS` entry is refused by its number, `entry 2
  must be a header name of letters, digits and -, with no value`. The
  refusals printed the URL whole, its password and query with it, and
  the entry as typed, a value written there by mistake included. The
  start's summary, `bin/migrate` and `bin/migrate-rollback` show `***`
  for a password, for a user name that stands alone, as a token is
  written, and for a query and a fragment. A MySQL or PostgreSQL URL
  that does not parse, one with a mistyped port or a `#` in its
  password, stops the start and both scripts: `AUTHWALL_DB is not a URL
  a database driver can read`, with what to check. The start tried it
  thirty times, and `bin/migrate` printed it whole. With PostgreSQL
  such a URL sent Authwall to `127.0.0.1:5432`, the driver's default,
  and not to the host it names.
  A password in a database URL's query, and the whole of such a URL,
  went into the collected log: a credential in such a log is rotated.
- The request log and Sentry keep the name of every query parameter
  and no value but those of `return` and `error`. The app behind has
  parameters of its own, and `api_key=…`, `signature=…` and `sid=…`
  were written as sent: only a name holding `token`, `secret` or
  `password`, and `code` and `state`, had its value hidden. A query
  with no `=`, as the token of an unsubscribe link is written, is
  hidden too, and so is a `return` nested more than four deep. An
  event and a span sent to Sentry keep six request headers:
  `User-Agent`, `Content-Type`, `Content-Length`, `Referer`, `Origin`
  and `Host`, the ones the request log writes without the three a
  gateway adds about the client.
  `X-Original-URI`, where nginx repeats the address it saw, went to
  Sentry with its query whole. `bin/log-summary --query` now groups
  requests by the names of their parameters.
  A key or a signature an app takes in its query went into the
  collected log, and a signature to Sentry: such a credential is
  rotated.
- A release pushes the image its run built, started and scanned, by
  its id. The checks build it once, save it, and scan that file with
  Trivy; the report lists every package in the image and every
  finding, and is kept as the artifact `trivy-report-sha256-…`, named
  by the image's id. The release built the image again to push it,
  and no scan was made of what it pushed. The job that holds the
  Docker Hub token installs nothing and runs no test or build: it
  loads that image and pushes it, where it installed every dev package
  and built the docs first. `bin/deploy <image>` builds nothing, and
  refuses an image whose version and revision are not the tag's. The
  scan still reports and stops nothing.
- A release pushes its commit and its own tag together, or neither, and
  no other tag; only the newest `v*` tag of `master` releases, one
  release at a time. `bin/release` pushed every tag of the clone: a tag
  left by a release whose push failed, or one made on another branch,
  went out with the next release and started a release of its own
  commit, and the run that finished last kept `latest` and the major
  tag, for an older version or one `master` never had. A push that
  fails takes its release commit and its tag back, and the release
  commit's title is `release: v…`.
- `latest` and the major tag stay with the newest release. One that ended
  after a newer one, its checks slower or its failed push run again, took
  both back to its own version; it goes out under that version alone.
- The docs on GitHub Pages stay with the newest release. One that ended
  after a newer one, or whose failed deploy of the docs was run again, put
  its older docs in their place.
- The workflows take every action by its commit, the image its base,
  `node:26-alpine`, by its digest, and CI npm 12.2.3: a tag moved to
  other code no longer runs unseen with the job's token, in the release
  job beside the Docker Hub token. They took tags, and `npm@latest`.
  Once a month Dependabot proposes newer actions and a newer base of
  Node 26, one pull request for each; npm and Node's major are raised by
  hand.

### Added

- `bin/provider-connect` lets a person back into the account they had when
  nothing else that is on signs in to it: their Google account was deleted
  and made again, with a new id, or they had a password before the
  passwords went off. The sign-in page tells them to ask the
  administrator. The command names the sign-in that was refused and, run
  with `--yes`, connects it
  ([Letting a person in](docs/cli.md#letting-a-person-in)). The same for
  GitHub, Microsoft, X and Discord. Before, a Google account made again
  got a second, empty account.
- A commit whose title breaks the commit rules is refused, in a clone
  `bin/configure` set up: it says what is wrong and what to write. A
  clone with hooks of its own keeps them, and is told titles are not
  checked there ([CLI tools](docs/cli.md#running-and-development)).
- `bin/clean` leaves a fresh clone, and `data/` as it was: everything else
  that is not committed goes, `.env` too, with the containers that
  `docker compose` started in the folder and the images
  `docker-compose.yaml` names. `bin/clean --remove-data` deletes `data/`
  too. `bin/configure` makes the clone work again
  ([CLI tools](docs/cli.md#running-and-development)).
- `AUTHWALL_COOKIE_NAME`: the session cookie's name, for a second Authwall
  on the same host name, as `authwall.tasks.sid`. With one name the two
  signed each other out: a browser keeps one cookie per name and host,
  whatever the port. Each Authwall keeps every `authwall.` cookie from its
  app, so neither app gets the other's session.
- A mailed code filled in by the browser goes over the six boxes: a
  confirmation's code, a magic link's, and the one that confirms an address.
  The first box is named for a one-time code, where Safari offers one from
  Mail; it kept the first digit alone.
- [Errors](docs/errors.md): what a person sees when something goes wrong,
  how to find a request in the log by the id they send, what reaches
  Sentry, and how the code raises an error.
- At the start and once a day Authwall asks its mail service whether it
  takes the key. A new key it refuses stops the start, and the error names
  the variable. One that worked before, deleted or switched off since, is
  an error in the log and in Sentry, and the start goes on
  ([AUTHWALL_MAILER](docs/config.md#authwall_mailer)). Before, only the
  first mail that did not leave told either.
- Google, GitHub, Facebook, X and Discord are asked the same way whether
  they take the client ID and secret, and the same stops the start or
  does not ([Enabling a provider](docs/oauth-providers.md#enabling-a-provider)).
  Microsoft is not asked: it says nothing of a secret without a code of
  its own.
- The profile offers "Remove photo" while a photo is set: a click takes
  the photo away at once and the initials come back. The stored file is
  removed, so its address no longer serves it. A photo could be replaced
  but never taken away.
- `bin/password-set` sets a new password for a person who forgot theirs,
  typed twice or piped in, and ends their sessions and tokens, as a reset
  by mail does. With no mail service nobody could: the seed leaves an
  existing account alone. `bin/account-remove` removes an account: one
  taken out of the seed still signed in, and only the person could delete
  it. Both name the account first, and `bin/account-remove` waits for
  `--yes`. The image has both
  ([CLI tools](docs/cli.md#binpassword-set)).
- Mails through a mail server of your own, or any other by SMTP, beside
  Resend, Mailjet and Amazon SES: `AUTHWALL_SMTP_URL`, as
  `smtps://user:password@mail.myapp.test`, and `AUTHWALL_SMTP_FROM`. The
  connection is encrypted and the certificate checked, always; only
  `?tls=off` in the address sends without, to a relay on a private
  network. The start signs in to the server as it asks a mail service
  about its key, and a wrong password, no STARTTLS or a certificate that
  does not hold stops it. No error shows the user or the password
  ([SMTP](docs/config.md#smtp)). `AUTHWALL_MAILER=auto` takes it last.

### Changed

- Under an allow list, a provider sign-in comes in by the addresses the
  rules admit and leaves the others out. With
  `AUTHWALL_ALLOWED_DOMAINS=corp.test`, a GitHub account that lists
  `mia@corp.test` and `mia@home.test`, both verified, signs in to an
  account that holds `mia@corp.test` alone; it was refused with "Email
  domain is not allowed" until `mia@home.test` was removed at GitHub. An
  address left out is not stored, shown or mailed, and finds no account.
  A deny rule on any of the addresses still refuses the sign-in, and it
  still needs one address the provider verified and the rules admit. The
  sessions and tokens of an account that keeps no address of its own are
  judged by its provider's addresses the same way.
- A first provider sign-in makes no second account
  when another account holds the verified address:
  the sign-in page asks to sign in to that account,
  then connect the provider from its profile.
  Where nothing else that is on signs in to it,
  the page says to ask the administrator (`bin/provider-connect`, above).
  Before, the sign-in made an account with no address of its own,
  which met "No unverified email found" when it asked to verify one.
  Google, GitHub, Microsoft, X and Discord vouch for addresses;
  Facebook vouches for none, and its sign-in is never told,
  or the answer would say to anyone which addresses have an account.
- `bin/build` ends with `bin/self-check`: the image is started as a fresh
  deployment starts it and probed, and one that fails is never pushed.
  Trivy scans that image, not the checkout.
- `bin/configure` shows on every line the time since it started and the
  step the line belongs to, and ends by saying whether it succeeded.
- `bin/configure` makes `.env` a link to `data/env`, where that is there
  and `.env` is not: settings kept in `data/env` outlive `bin/clean`.
- A WebSocket's upgrade refused (a target that is not a path, an
  Authwall page, no sign-in) or failing reaches the error handler, and
  Sentry hears of each; its status line is the same. A WebSocket the app
  behind drops before answering is answered `502 Bad Gateway`, where the
  connection was closed with no answer.
- The app behind not answering, cutting its answer, or dropping a
  WebSocket reaches the error handler: the log line is `[error_handler]`
  with the error met on the way as its `cause`, and Sentry hears of each,
  where it heard of none. The 502 is `text/plain`.
- A refusal written straight to the answer is thrown, and the error
  handler answers it: a script's personal access token refused, a request
  whose target is not a path, a sign-in cookie sent twice. The log and
  Sentry hear of each, where they heard of none. A script reads the same
  status and sentence; the cookie's is one sentence now, "Your sign-in
  cookie was sent twice: the extra one is erased, try again".
- Sentry hears of every error the error handler meets, a refusal too,
  such as a wrong password; it heard only of an error of status 500 and
  up, or of none.
- The page's own error sentences are one sentence each, with no final
  full stop, as the server's are: "Passwords do not match", "Authwall
  could not be reached: check the connection and try again".
  The confirm step's reason too: "Disconnecting GitHub needs the owner:
  confirm it is you, then disconnect it again".
- One search for the id a person reads in "An error occurred [req_…]"
  finds every line of the request in the log: its beginning, the error
  with its stack, its answer. The id was on one line only, and a second
  search by the log's own group id found the rest.
- Active sessions lists this device and the 20 other sessions used most
  recently, newest first, then how many more there are:
  "1,980 more sessions, not listed: Revoke all other sessions signs them
  out too." `/auth/status` sent every live session, in the order they were
  made, on every switch between account pages: 569 KB at 2,000, and a page
  186 screens long with Revoke all at its foot. It now sends the 20 and
  `sessions_unlisted_count`.
- The documentation is set in Inter, shipped with it under the SIL Open
  Font License: every reader sees the same letters, and no font is asked
  of another address. The text shows in the system's font until Inter
  arrives. It was set in each machine's own font.
- The documentation has a new look. The sidebar holds four groups,
  Guide, Run it, Sign-in and Reference, the page's own open, each opened
  and closed by its title; it was one list. The top bar carries the
  search, reached from anywhere with Ctrl K (⌘ K on a Mac), the links
  Guide, Reference and Changelog, and the icons; Reference shows its
  pages on a click, Enter or Space, and Escape or a click outside hides
  them. A code block names its language in its corner, and Copy shows
  there under the mouse. A note, a tip or a warning is tinted in its own
  colour. Below 1024px wide, on a phone or a tablet, the sidebar is a
  drawer behind the menu button at the top left: Tab stays in it, and
  Escape closes it. On a phone it stood above the article and took up to
  half the screen.
- The repository's `docker-compose.yaml` runs MySQL 8.4.13, the newest
  of the 8.4 line; it ran 8.4.8. The server brings a data folder made
  by 8.4.8 up to date at its first start.
- `bin/release` stops when no line stands under `## Unreleased` here, and
  a release's heading carries its day: `## 1.18.0 · 2027/01/15`.
- A sign-in asks before it removes an account. Where an account holds
  an address it never confirmed and has nothing else to sign in with, a
  magic link, its code or a provider that vouches for the address took
  the address, removed that account and started a new one, without a
  word: someone who had signed up with a password where no confirmation
  is asked lost the account and its user id. The page of the link, the
  page of the code and the sign-in page after a provider now say so
  first: the owner signs in with the password and keeps the account;
  "Start a new account" removes it. `GET /auth/status` carries the ask
  once as `ask_not_mine`.
- The same ask stands at the two other proofs of a mailbox. A provider
  connected from the profile, and an email change confirmed by its
  link, took such an address and removed the account that held it. The
  profile now says so first, with "Connect anyway" under it, before the
  owner is asked to confirm; the page of the change's link says so
  above its button, with "Change anyway". Where a confirmed address is
  required, that link, mailed for a change someone else asked for and
  pressed by the owner of the mailbox, removed her own account.
- An account in use is no longer removed once a confirmed email
  becomes required. Where nobody was asked to confirm, a person
  signed up and was in at once. When the requirement was turned on
  later, by `AUTHWALL_CONFIRM_EMAIL_REQUIRED` or by setting up a
  mailer, anyone who signed up with that person's address took it,
  and the account was removed with its user id: no mailbox and no
  password of hers was needed. Authwall now keeps the time an
  account was first let in, and a sign-up, an added address or an
  email change never removes such an account: they read "Email
  already exists" and "Email already registered", and its owner
  confirms the address at the next sign-in. A sign-up nobody
  finished, held at the confirmation from its first minute, goes to
  the next sign-up as before, and who proves the mailbox is asked
  first, as before. The time is a new column, `users.entered_at`,
  added by a migration at the start; an account with a session that
  reaches the app gets it then, another at its next sign-in.

### Fixed

- José signs in however the `é` of his username is typed: as one character,
  as keyboards send it, or as an `e` and an accent, as a name copied from
  some systems has it. The other way he read "Invalid username or
  password", and anyone could sign up by it, a second José to the eye. An
  address the same, by a password, a link, a code or a reset.
- The logo a page shows while it loads is gone once the page is ready, on a
  slow device too. Short of time, WebKit could keep it in the page: unseen,
  but there for a screen reader.
- A page opened while Authwall does not answer, during a restart or with
  its database away, says so under its logo and opens by itself once it
  does. It asked once and stayed at the logo for good. A gateway's error in
  JSON is no answer either: it drew every provider's button, the ones turned
  off too, and turned an open account page to sign-in.
- A username or an address with 300 spaces around it is refused in words.
  With MySQL or PostgreSQL a sign-up with it, or a sign-in link asked for
  it, read "An error occurred".
- On SQLite, an address is removed and a provider disconnected while
  another program, such as `bin/password-set`, writes to the database
  file: each waits its turn, up to 5 seconds, as every other save did.
  They answered "An error occurred" at once, and the address or the
  provider stayed.
- A sign-in page left open for a day signs in at the first press, and so
  do two opened at once, as a browser opens its tabs again. It read
  "Invalid CSRF Token", and the password had to be typed again. The same
  for a sign-up, a password reset and a magic link, and for a profile
  whose owner signed out and in again in another tab.
- A profile open while another account signs in, in another tab, changes
  nothing: it shows that account and says so. Its first save was refused,
  its second went to the other account and read "Profile saved.". With
  nobody signed in, a save turns to the sign-in page and comes back; it
  read "Authentication required".
- With `AUTHWALL_WEBSOCKETS` on, `/auth/sidecar` answers a gateway's
  question about a WebSocket as about any other request. It answered
  `404`, so a gateway that passes WebSockets on, as the Caddy sidecar
  example of 1.17.3 does, refused every one, a signed-in person's too.
  The page's `Origin` stays the gateway's to check, as with the setting
  off.
- The sign-in pages open on an iPhone or iPad with iOS 12. Before iOS
  13.4 they stayed at the logo: `?.` and `??`, newer JavaScript than its
  Safari knows, stopped the page's whole script. Before iOS 14.5 icons,
  fields and buttons touched: its Safari sets a gap in a grid alone. The
  pages are written for Safari 12 now, and a test keeps them to the
  oldest browsers `.browserslistrc` names, Chrome 69, Edge 79, Firefox 62
  and Safari 12; in newer browsers nothing moved.
- A long email address wraps where the code from the email is asked for, in
  Safari 15 and older too: there it ran out of the card, its end cut off.
- The documentation site works in the oldest browsers `.browserslistrc`
  names too. On an iPad with iOS 12 the search found nothing, the theme
  switch did nothing, the menu's rows stood in two lines, and with the
  iPad on its side the single page went back to its top at every scroll.
  In newer browsers nothing moved.
- On MySQL, the start after one stopped in the middle of the migrations,
  killed by a probe or its host gone, comes up: it takes back what the
  migration it stopped in made, releases the lock the stopped start left,
  writing `[migrations_lock_released]` with the migration's name, and
  applies it again, whole. It waited a minute and stopped on the lock;
  with the lock released by hand, it stopped on what the stopped start
  had made already, such as "Duplicate column name". MySQL commits each
  step of a migration at once, the lock with the first. Each start,
  `bin/migrate` and `bin/migrate-rollback` now hold a lock by name while
  they work on the migrations, which MySQL ends with their connection:
  copies started together still take turns, a start waits for a script at
  work, and the lock a start finds set while it holds its own is a stopped
  start's. The scripts take back what a stopped start made too. On a
  Galera cluster, where a lock by name is one node's and Percona XtraDB
  Cluster refuses it, none of this runs, and a start stopped midway is
  left as before. A table or a column of another app with one of
  Authwall's names stops the start and stays, as before, but in one case
  the deployment guide names.
- On MySQL, the start after one the database refused in the middle of a
  migration comes up once the cause is put right: a user without the
  `ALTER` right granted it, a full disk given room. Every start stopped on
  what the refused one had made, "Table 'users' already exists", until
  someone dropped it by hand. What a start of an earlier version left so,
  the deployment guide says how to have taken back.
- A claim of an address that fails on the way, the database refusing a
  step of it, takes nothing from the account that held the address
  unconfirmed: the account keeps it, and its photo. A sign-up with a
  provider, an add, an email change and a "Not my account" let the
  address go before the claim was made: one that failed, or a change
  whose link a recovery had ended a moment before, left the address with
  nobody, and removed the account with nothing else to sign in with.
  A sign-in by code or link deleted the photo of the account it removed
  before it was done: one that failed kept the account and lost its
  photo. A connect of a provider that failed after the provider was added
  was answered "already connected" the next time, its addresses never
  added; a "Not my account" spent its link first, and read "Invalid or
  expired verification link" the next time. Each now goes through whole,
  or leaves everything as it was.
- "Resend code" a minute after a confirmation code sends a new one, and
  an email change asked again for the same address a minute later goes
  out. Each waited for the whole life of the first and a minute more,
  "Code already sent, please wait" for 11 minutes and "Email change
  already requested, please wait" for 31: the time a code or a link was
  made was written as its end. An email change's approval kept its end
  as its time too, and so did the reset link a verification hands over
  with an address. Each now keeps the time it was made.
- A sign-in link or code to an address the access rules allow, for an
  account that holds an address they deny, reads "Email is not allowed"
  each time it is tried, and signs in once the rules let the account in.
  The refusal spent it: tried again, it read "Invalid or expired code" or
  "Invalid or expired magic link", and with the rule lifted it still did.
- A form says what came of its own post. A refusal was kept for
  `/auth/status` and went to the first tab that read it: with the
  profile open in two tabs, the one that saved said "Profile saved." for
  a name refused, and the other showed the refusal. A post of the page
  is now answered with its refusal itself, and nothing is kept. A page
  in Authwall's place, as a hotel's Wi-Fi portal or a proxy answers, a
  redirect or a gateway's error read as a save too; each now reads "The
  request did not go through, try again". A photo refused is no longer
  chosen, so the next save does not send it again. "Profile saved." and
  "Password updated." go when the next save starts, never stand beside
  a refusal, and each stands its own three seconds: an earlier one's
  timer hid a newer one early. A name of 150,000 letters pasted reads
  "The form is too large to send: shorten what you typed", where the
  page said "Profile saved." and nothing was saved.
- A double click on a "Revoke" button ends the session or the token it stands
  by, and no other. That row was gone before the second click came, the next
  one had moved under the pointer, and it was ended too, with nothing said. A
  button waits for the answer to its post before it takes another press: a
  token's "Revoke" pressed twice on a slow line read "Personal access token
  already revoked".
- An email change asked for an address within a minute of the last
  ask for it is told "Email change already requested, please wait" at
  once. An account with no confirmed address was asked to confirm it is
  its owner first, and the confirmation was spent on that refusal: once
  the minute was over, it was asked again. A change asked in one tab
  keeps the confirmation another tab waits on: its code read "Nothing was
  confirmed: the action is no longer waiting, start it again".
- After a change of view the keyboard goes on in the new one: the focus
  goes to its heading, which a screen reader says. It was left where the
  view before had been: from "Back to sign in" the next Tab went to the
  footer, out of the page, and only then to the form. Each view has its
  name in the tab, a bookmark and the history, as "Sign in - Authwall"; all
  were "Authwall". A screen reader finds the parts of the profile, the
  sessions and the tokens by their headings, and the page's main part.
- Remove beside an address on the profile removes that address, and the
  page that asks to confirm it says which. An account can hold several, as
  after a GitHub sign-up with two verified ones: each button removed the
  oldest, most often the primary, and another became the primary. With
  `AUTHWALL_CONFIRM_EMAIL_REQUIRED=true` none could be removed: only the
  last verified one cannot.
- Mail to an account goes to its primary address, the one the profile
  marks. After an email change it went to an older address of the account,
  if it had one: with a Google account connected under a Gmail address,
  every notice of a sign-in or a new password went to the Gmail, none to
  the address just chosen. The profile's heading and `bin/activity-summary`
  name the account by its primary address too.
- `bin/log-summary` counts a request that runs over midnight, on the day it
  ended: its first line is found in the file of the day it began. It was in
  neither day's count.
- `bin/activity-summary` prints a busy period too. A night of password
  guessing left 200,000 events, and it stopped at "Maximum call stack size
  exceeded", on any database from about 125,000 events on. On SQLite it
  also stopped at "too many SQL variables" once 32,766 people were in the
  period, on PostgreSQL at 65,535. `bin/log-summary` stopped the first way
  over a day a scan tried as many different paths.
- `bin/activity-summary` calls a period with a start or an end given a
  custom one, in whatever order the options stand. With `--days 1` after
  them, a week read "last day", in the text and in the JSON.
- People signing up hold no one else up. Each password was hashed inside
  the sign-up's database transaction, and SQLite has one connection: with
  twenty sign-ups at once every page waited 3.5 seconds, the app's own
  too. The hash is made before the transaction now. On PostgreSQL and
  MySQL each sign-up held one of ten connections as long.
- A page under the cookie domain sends JSON to an app on another of its
  domains, with the person's cookies. Authwall answers the browser's
  question before it, a CORS preflight, itself: yes to a page that shares
  its sign-in, on its own host or under its cookie domain, nothing to any
  other, and the app never sees it. The question went to sign-in, and the
  browser gave up: "Failed to fetch". Behind nginx or Caddy as a sidecar
  the gateway answers it, as the sidecar examples now do.
- Every action of the sign-in pages is reached by Tab and done by Enter.
  "Forgot password?", "Sign out", "Sessions", every "Back", "try again",
  "Resend", "request another email" and "Upload photo" were passed over
  by Tab, so the keyboard could neither sign out nor ask for a reset; and
  Enter in a field sent the sign-in alone. It sends each form now, once
  while its post is on its way. A form a browser sends without the
  page's script posts, and nothing typed goes into the address.
- The keyboard's focus shows on every button and link: a ring of the
  primary colour, 5.4 to 1 or more against the card, its grey rows and
  the page. It was a pale halo, 1.32 to 1, that no eye could follow; in
  forced colours the fields, the buttons, the links and the
  documentation's search field showed no focus at all.
- A person who asked their system for less motion is taken to a new access
  token, and to the first match of the documentation's search, at once. The
  page slid there for them too.
- A screen reader is told each error as it shows, and which field it is
  about; each code box is "Digit 1 of 6", in a group named by the words
  above it, and "Upload photo" is a button. The light grey text reads 5.3
  to 1 on white, where it read 2.6, and a token's "expires in 3 days" 6.6
  to 1, where it read 3.0. A long address in an error wraps inside it;
  it ran out of the card.
- An error met where the work goes on with no answer to give (a mail that
  does not leave, the hourly removal of old records, the check of an open
  WebSocket's session, an upload's temporary file not removed) reaches
  Sentry, and the log holds its stack. It was logged by its message
  alone, and Sentry never heard of it.
- A theme's `spa.html` removed while Authwall runs, or made a link that
  leads out of its folder, is answered `500 An error occurred [req_…]`;
  the log under that id names the file, and Sentry hears of it. It was
  `200 Empty page` and a setting's name, which nothing logged.
- An error on a page that would send the person back to that same page,
  their profile when signed in, is answered there, never a redirect
  without end.
- A session the access rules came to refuse opens the sign-in page, which
  says why, as "Email is not allowed", and signs in with another account
  there. The sign-in page sent it on to the app's page, which sent it back
  to sign in, until the browser gave up with "too many redirects", behind
  a gateway with the sidecar too.
- A mail's time, `{{date}}`, is in UTC and says so: "Nov 28, 2026 ·
  05:53 UTC". It was the server's own hour with no zone, so a reader in
  another zone read a new sign-in or a password change at the wrong hour.
- The letter about a connected account that gives no address, as one of
  X or Discord may, reads "Your X account was connected to your account".
  It read "Your X account () was connected". In an operator's own
  templates too, brackets around a placeholder alone, `({{email}})`, go
  when its value is empty.
- An account with no email address, held where a confirmed one is
  required, is asked on the confirmation page for one; adding it sends the
  link there. A username sign-up under the default flows, or an account
  from before the email flow, met "Verify your email" with only "Send
  verification email", which answered "No unverified email found", and
  could not get past it from that page.
- An account held where a confirmed address is required, signed in ten
  minutes ago or more, is told "Sign in again before adding an email"
  with a **Sign in again** button under it, on the confirmation page and
  on the profile: it signs out and opens sign-in, which comes back to that
  page. Nothing on either page did it: only Back to profile, Sign out and
  signing in again got through.
- A person who mistyped the address at sign-up, held where a confirmed one
  is required, puts it right: "Check your email" and "Verify your email"
  name the address, with "Wrong address? Change it" under it, and Change on
  the profile opens the same form. The right address takes the wrong one's
  place and gets its link; the letter at the wrong one does nothing any
  more. An account made by email alone could not be saved: Remove answered
  "it is your only sign-in method", an add "Email already connected",
  Change "Email verification required", and no page named the address. A
  theme copied from an earlier `spa.html` keeps its pages until it takes
  the new ones.
- The notice after a sign-up counts down in English, "in 51 seconds", where
  it read "in 51 second"; and a letter past its time has expired, where the
  page said "They expire in now." (AW-164).
- A password reset link that is used, past its time or cut short says so as
  its page opens, "Invalid or expired reset link", with a button to ask for
  a new one. The page showed the form, and the person typed a new password
  twice before they read "Reset token already used", with nothing pointing
  to a new link. A theme copied from an earlier `spa.html` keeps its page
  until it takes the new one.
- A verification link of an address its account no longer has is refused as
  expired. One mailed at the very moment the address was removed stayed
  open, and gave the account to whoever read that mailbox, with a new
  password to set.
- Two addresses added to one account at the same moment, from two browsers,
  leave it one: the other browser reads "Email already connected". Both
  were added.
- A profile photo over the 5 MB limit is answered "This photo is too
  large: up to 5 MB" where "Invalid image" is, and Sentry receives nothing.
  It was answered "An error occurred [req_…]", and every such photo reached
  Sentry as an exception, `MulterError: File too large`.
- A name typed on the profile stays till it is saved. The success of any
  other form there (a password changed, the photo removed, a session signed
  out) put the stored name back over it, without a word, and hid a photo
  chosen and not saved yet, which the next save then sent, unseen. A photo
  saved was sent again with every later save, and Firefox kept one chosen
  through a reload with no sign of it (AW-163).
- A profile photo that does not load, such as one a provider kept at an
  address that expired, or a file just chosen that is no picture, shows the
  initials, as with no photo. It showed a broken image.
- The initials in the avatar of a profile with no photo keep each letter
  whole: a name whose word starts with an emoji or a flag showed half of
  it, a broken character ("А�" for "Анна 🙂"), and a letter typed with its
  accent apart lost the accent.
- Behind the nginx and Caddy sidecar examples and the nginx recipe, the
  app gets its own `Authorization`, a bearer token of its own or `Basic`,
  as behind Authwall itself; only Authwall's token, `Bearer awp_…`, is
  dropped, once Authwall has checked it. They dropped every
  `Authorization` before the app. A config copied from an earlier example
  keeps dropping them until it takes the new lines.
- No page of the documentation scrolls sideways on a phone or a tablet. A
  heading or a paragraph with a word longer than the column, a setting's
  name or a URL in code, breaks it inside the column; a table keeps its
  words whole and scrolls on its own. At 375 px four pages were wider than
  the window, the settings page by 69 px, and at 761 px the settings page
  still was.
- `AUTHWALL_CONFIRM_EMAIL=off` turns confirmation off. A sign-up by email
  or with Facebook gets a plain welcome, no link and no code, and goes
  straight in; `AUTHWALL_CONFIRM_EMAIL_REQUIRED` left unset resolves to
  disabled with it. The sign-up mailed the link and the code anyway, and
  with the email flow every new account waited at "check your email" until
  the link was opened, on a page that hid the box for the code. An address
  added later is still confirmed, by its link alone.
- A third personal access token within the hour is created. The limit of
  five an hour counted requests, and a token takes two, the first only
  asked to confirm it is you, so the third was refused once its owner had
  confirmed it. Five tokens are created an hour now, and the sixth is
  refused before its owner is asked.
- An app's own bearer token reaches it once personal access tokens are on.
  Only a token of Authwall's form, `awp_…`, is Authwall's; any other
  `Authorization` passes untouched, counts as no failed attempt, and the
  session decides, over HTTP and WebSockets. Authwall answered such a token
  401, on a public path too, and counted it as a miss, so 20 of them
  blocked the client with 429. A WebSocket with the app's `Authorization`,
  `Basic` too, opens on its session cookie and takes the header to the app,
  with tokens on or off: it was refused.
- The documentation's header follows the rulebook: GitHub, then the theme
  switch, last at the right edge; the switch is one icon showing the
  current theme, the sun or the crescent, the size of the GitHub icon, and
  no icon has a frame. The search sits over the content column. The theme
  is set before the page shows, and with site data blocked the page still
  works: its script stopped at its first line, taking the search, Copy and
  the switch with it.
- A mistyped `AUTHWALL_PUBLIC_URL` stops the start, naming it:
  `AUTHWALL_PUBLIC_URL must be an http:// or https:// URL`.
  Authwall started, and every sign-in answered 500.
  `AUTHWALL_UPSTREAM_URL` stopped the start only once the database was
  made, naming nothing and printing the value; it is named now, and no
  value is printed. Each provider's redirect URL is checked as well.
  A trailing slash on the public URL is dropped: every mailed link began
  `//auth/` and landed on the sign-in page.
- A magic code signs in after its page reloads, and in another tab of the
  browser that asked, as the page promises.
  The page said "Session expired" without asking the server:
  the address it was sent to lived only in the page.
  `POST /auth/magic-link/confirm` now takes the address from the browser
  that asked when none is given,
  and a browser that asked for none is told so.
- A wrong digit in the boxes of a mailed code is put right by a click on it
  and the right digit. The box kept the one it held, and took another only
  once Backspace had emptied it.
- A code of 7 to 9 digits that confirms an address, `code_length` in
  `config/settings.yaml`, has all its boxes in the card. Their row was wider
  than it: the first and the last were cut off, and the focus on the last
  moved the whole card aside.
- "Verification code", the words above the boxes of the code that confirms
  an address, leads to the first box when it is clicked. It led nowhere: to
  a field that is hidden there.
- A code typed for a sign-in asked while `AUTHWALL_MAGIC_LINK` was `link`,
  after a restart that turned codes on, reads "Invalid or expired code",
  as any wrong one, and counts as one for the IP address that typed it.
  It read "An error occurred": the mail had carried a link alone, and the
  code was compared with nothing. Asked again a minute after that mail,
  Authwall sends a code, and it signs in.
- "Confirm it is you" asks for a code only once one was mailed for what
  waits; with none it offers to send one. Opened by its address, after a
  mail that could not go, or with a code that went for another action, it
  said "Enter the code we sent to ann@example.com". "Send a new code" sends
  one, says that it went, and shows when the next can be asked: three quick
  presses sent three codes, of which one worked, and the page said nothing.
  A theme copied from an earlier `spa.html` keeps its page until it takes
  the new one (AW-90, AW-165).
- A profile form refused for its own reason shows its own error. After a
  "confirm it is you" left unanswered, such as for Disconnect, the next
  form refused for anything (a wrong current password, the last way in)
  opened that old ask instead.
- An action that needs the owner opens "Confirm it is you" whatever was
  confirmed before it. An address added with a typo, confirmed and then
  corrected read "Confirm it is you before adding an email", with nowhere to
  do so for ten minutes; so did another first password, a second address or
  account to remove, and the account's removal left after its password. An
  action refused for its own reason says it while the same one, asked
  before, still waits: "Invalid email" was hidden behind the old ask. A
  theme copied from an earlier `spa.html` keeps its page until it takes the
  new one.
- The documentation works from the keyboard: Enter and Space press the
  theme switch, the Copy buttons and the links, Shift+Tab goes back, and
  Space, the arrows and End scroll. Every key but Tab jumped into the
  search box. A character typed outside a field still starts a search.
  Escape or Tab out of the search results closes them, and a link focused
  going back up the page is no longer hidden under the header.
- The demo bar, the row of links for whoever makes a theme, has one to every
  screen: the page of a mailed link, "Confirm it is you" and the four of an
  email change had none. In a narrow window its links ran out of the bar, the
  first of them above the window; the bar grows with them.
- A page or a form sent to the app just as the app closes an idle connection
  is answered. It read `502 Upstream service unavailable` now and then, the
  more often the farther the app: Authwall used a connection again for as
  long as the app kept it, and now does within half a second alone. A load
  balancer in front lost requests to Authwall the same way: a connection
  idle for six seconds was closed, and now stays open for fifteen minutes,
  longer than Traefik, Google Cloud's or Cloudflare keep theirs.
- A form whose post never reaches Authwall says so, and its button comes
  back: no connection, or a proxy's error page such as a 502 or a 413. It
  showed success ("Profile saved.", the profile after a confirmation that
  failed), showed nothing, or stayed on "Please wait…". Sign-out says so
  too, rather than leaving you where you were.
- A password manager tells the current password from the new one on the
  profile, and offers to save the new one, and the browser offers your name
  for the display name: these four fields did not say what they are for.
- The bar under a new password is green for one both long and mixed alone,
  with a word at its end for what its colour says: "Too short", "Easy to
  guess", "Could be stronger" or "Strong". It counted characters, and ten of
  any were green, `password123` and ten letters "a" too. The profile's form
  has the bar now.
- Each form that takes a new password says how long it must be, "At least 8
  characters" under the field, and a shorter one is told so before it is
  sent. The strength bar stays red until the password is long enough: with
  `AUTHWALL_PASSWORD_MIN=12` it called 10 characters strong, and the refusal
  came after the password was typed twice (AW-63).
- An account with no password, signed in by a link or a provider, sets its
  first one from the profile: the form is **Set a password**, with no
  current password asked; it always asked for one, and refused without it.
  An account with no confirmed email or username is told a password needs
  one.
- `bin/migrate` and `bin/migrate-rollback` work on the database
  `AUTHWALL_DB` names, the one the server migrates when it starts, and print
  which one first; they always worked on `data/db.sqlite3`, making it if it
  was missing. `bin/activity-summary` is in the image, so it runs in the
  container as the docs say. `bin/run_knex.js`, which never ran, is gone.
- `bin/migrate-rollback`, `bin/activity-summary` and `bin/provider-connect`
  say that the SQLite file `AUTHWALL_DB` names is not there, and make none.
  A mistyped path left an empty file behind: the rollback found nothing to
  roll back in it and exited 0, and the other two stopped at "no such table".
- A password change, on the password form or the profile, is all or
  nothing: the new password is written in the same step that ends the
  other sessions, the links in flight and the personal access tokens. A
  failure between them left the new password in place beside a session
  and a token their owner believed ended.
- A sign-up by a magic link or its code is all or nothing: a failure while
  the account is made leaves no user behind, and the same link or code
  works again. It left a user with no address that nobody could sign in
  to, and the link spent, so the next try read that the link was invalid.
- A sign-in or sign-up link opened by someone signed in already goes to its
  `return`, an app's page, as after a sign-in; it went to the profile and
  dropped it.
- A confirmed email change is answered at once, and a notice to the old
  address that fails is logged instead of undoing the change: the notice
  went out inside the change's transaction, before its commit.
- Disconnecting a provider is refused when only an unconfirmed address
  would remain and the account has no password: a magic link for that
  address is refused until it is confirmed, so the account was left with no
  way in. With a password, the address stays a way in.
- A mail that failed to send holds no wait: asked again at once, a magic
  link, a verification link, an email change's approval or link, and a
  confirmation code are sent. Each held the address's minute as if sent, so
  the next ask was told "Check your email", or "Please wait", for a mail
  that never left; Resend after a sign-up whose welcome failed waited too.
- An email change's approval stays when the link it sends to the new
  address fails to leave: opened again, it sends the link. It was spent
  before the mail went, so the same approval read "Invalid or expired
  approval link", and the change had to be asked for again.
- A database Authwall cannot write stops the start, naming it: "the
  SQLite file … cannot be written (check its owner and mode, and its
  folder's)", or "user … cannot write to database …". Authwall started on
  it, its health check answered 200, and every sign-in answered a bare
  500, since no session could be written.
- A long address, name or token breaks where its line ends, in every view:
  the page that names the address a reset link went to, the one that asks
  for the code, sign-out, the email change and a new token. It ran out of
  the card, which cut its end off, on a phone and on a desk alike, so a
  slip in the address went unseen; a new token also ran under its copy
  button. The head of the profile shows the address whole too, and a name
  it cuts with "…" in its tooltip.
- A theme folder mounted without `spa.html` stops the start, naming the
  file. Authwall started, its health check answered 200, and every page a
  person opened said only "Empty page" and the route's name.
- A folder of email templates mounted without one of them stops the
  start, naming every file missing. Authwall started, its health check
  answered 200, and the first mail that needed the file failed: the person
  saw "An error occurred" and nothing reached their inbox.
- A data folder Authwall cannot write stops the start naming it, the user
  it runs as and the `chown -R` to run on the host; so do a folder of it, a
  `secret.key` it cannot read, and a read-only mount. It stopped on a bare
  "EACCES: permission denied, mkdir '/app/data/logs'", or started with an
  `uploads/` it could not write.
- A first start that runs out of disk room as it writes `data/secret.key`
  leaves no key, and the next start makes a whole one. The bytes written
  stayed as the key: with 20 of them every start after it stopped ("must be
  at least 32 characters"), with 40 Authwall ran on a shorter key, with no
  word.
- `AUTHWALL_COOKIE_SECURE=true` with an `http://` public URL stops the
  start, naming both. Authwall started, and every sign-in landed on the
  sign-in page again with no error, since no browser keeps a `Secure` cookie
  from a plain-http site; WebKit does not keep one from `localhost` either.
- A theme's `spa.html`, or with a mailer on an email template, that the
  user Authwall runs as cannot read stops the start, naming the file, the
  user and the folder. Authwall started, its health check answered 200, and
  every page answered "An error occurred", or the first mail needing the
  template failed.
- An upstream that is Authwall itself no longer passes requests round
  without end: its own address stops the start, and another name for it is
  answered `508 Loop Detected` at the first request. One visit went round
  until the process held thousands of open files, behind a health check
  that answered 200.
- The Docker image answers on IPv6. It listened on IPv4 alone: on a
  network with IPv6 (an IPv6 Kubernetes pod, a Compose network with
  `enable_ipv6`) a proxy or a health check that came to the container's
  IPv6 address got "connection refused", and nobody reached the sign-in
  page. It listens on `::`, IPv6 and IPv4 at once, with `LISTEN` unset or
  blank; where the kernel has IPv6 off, on `0.0.0.0` as before.
- An IPv4 client is named by its IPv4 address in the audit log, at a
  token's last use, in the log and to the app behind, as on the sessions
  page. Where Authwall listened on `::`, or a proxy wrote it so in
  `X-Forwarded-For`, they said `::ffff:203.0.113.7`.
- Every field of the pages has an edge that shows, 3 to 1 against the card;
  it was 1.24 to 1, and the boxes for a code, with no label and no
  placeholder, hardly showed at all. The version link, the badges
  "Unverified", "Linked" and "Expired", and the texts of a row under the
  pointer read at 4.5 to 1 or more. A field with the focus has a thicker
  indigo edge.
- A copy that starts while another applies the migrations waits for it,
  up to a minute, and comes up: two copies started together on an empty
  database both do. On MySQL the second stopped on "Migration table is
  already locked", and on MySQL or PostgreSQL either could stop on
  "knex_migrations already exists". A lock still held after the minute,
  as a start stopped midway leaves it, stops the start, naming the
  statement that releases it.
- With JavaScript off, every page says "Turn on JavaScript to sign in."
  under the logo. It showed the logo alone on an empty page, with no form
  and no word of why.
- A public path that can never match a request stops the start, naming
  it. `lib/*` with no leading slash was dropped without a word, and
  `/lib/*.js`, `/lib/**`, a query, a `..` or a `%20` were kept as paths no
  request has: the files stayed private, and every visitor was sent to
  sign in for them.
- An app that answers before it has read an upload, as a `413` for one
  over its limit, and closes its connection reaches the person with its
  own answer. Authwall went on writing the upload into that connection,
  the write failed, and the person got `502` "Upstream service
  unavailable" for the app's own answer.
- An account page reached with nobody signed in, by Back after a sign-out
  or after a sign-out in another tab, turns to sign-in, which comes back
  to it. It stayed on the page: the profile showed "(no name)" and
  "Loading…" for good, and the sign-out page told a person already
  signed out "You're signed in as" them.
- A page opened by its address says only what is so. A bookmark or a link
  to a page that tells of something done read "Email updated", "Email
  verified!" or "We've sent a password reset link to your email" with
  nothing changed and nothing sent, signed in or not. It opens the form
  that does it now, the profile or sign-in. In the tab where it was done
  the page stays through a reload, Back and Forward, and keeps the address
  it names: the notice of a letter read "your email" once the phone had
  reloaded it on the way back from the mail app. With every address
  confirmed, "Verify your email" goes on to the page the person was held
  on, or to the profile: it offered a letter that never went.
- The page of a way in that is off, or one that mails where there is no
  mailer, opens sign-in, or the profile of one who is signed in. Its
  button led to sign-in with no word, or read "The request did not go
  through (HTTP 404), try again". A sign-in link mailed before magic links
  were turned off says "This link cannot be used here", where it asked to
  reload the page and try again.
- A sign-out from a link that names a page to come back to (`return`) comes
  back to it; the Sign out button posted without it, and the person was
  left on the sign-in form.
- The sessions page shows the address a session was last used from, as
  the security notes say, so a cookie copied and used from another
  network stands out. It showed the sign-in address for good. An address
  of more than 64 characters, the client's own words with
  `AUTHWALL_TRUST_PROXY=any`, is kept to its first 64: a sign-in from one
  answered 500 on MySQL and was sent back to sign-in on PostgreSQL.
- The app's live connection, a WebSocket, moves that address too. A
  cookie copied and used from another network for WebSockets alone, no
  page opened, moved only the time: the sessions page showed its owner's
  own address beside "just now".
- An app's answer that closes its own connection (`Connection: close`)
  leaves the person's open: Authwall drops the headers of the app's
  connection (`Connection`, `Proxy-Connection`, `Keep-Alive` and the ones
  `Connection` names), as a proxy does. An upload the app refused at once
  showed Safari "Load failed" in place of the app's `413`, and Firefox at
  times a network error; Authwall now reads and drops the rest of the
  upload, for at most five minutes.
- A database whose migrations lock table holds two rows starts again:
  two copies started together on an empty database could each make
  knex's lock row, and every start then waited a minute and stopped on a
  lock nobody held, which the `UPDATE` its message named did not release.
  The rows after the first now go.
- A stop while a request is in flight on a keep-alive connection, as a
  deploy under traffic sends one, exits 0 once the answer is out,
  "[express_run] closed" its last line. It exited 1 with a stack trace of
  "No ALS context", like a crash.
- A stop with `AUTHWALL_SENTRY_DSN` set while Sentry does not answer, as
  behind a firewall that drops packets, exits 0 within three seconds. Every
  stop waited ten seconds and exited 1, like a crash: the SDK's requests
  had no deadline, and the last one kept the process alive.
- A stop with WebSockets open exits 0 at once: each socket closes, at the
  person's end and at the app's. Every such stop waited ten seconds and
  exited 1, like a crash: the server's close waited for the sockets, and
  nothing closed them. An answer that never ends, an event stream say,
  now has five seconds of the stop to end, then it is cut, where it held
  the stop the same way; a WebSocket asked for once the stop began is not
  let in.
- `AUTHWALL_COOKIE_SAMESITE=strict` with a provider sign-in stops the
  start, naming the providers. It started, and every provider sign-in
  landed on the sign-in page signed out, with no word: the way back from a
  provider is a navigation its page starts, which no browser sends a
  `SameSite=Strict` cookie with.
- A profile save keeps its session: it ends 30 days after the sign-in, and
  a WebSocket open on it stays open. The save made a new session, so the
  30 days began again at every save, and a copied cookie kept alive by
  saves never ended; the page's own WebSocket closed with the old one.
- A sign-in name with a NUL, or another control character, answers
  "Invalid username or password" and is recorded, the name without it. On
  PostgreSQL it answered "An error occurred" and left no record, and a
  token label with one answered 500. Every text field of an event, and a
  token's label, is stored without control characters.
- After a wrong password the sign-in page keeps the name typed in its
  field, the password field empty; the name came back empty, and was
  typed again.
- Two copies started together on an empty PostgreSQL database both come
  up. When their creates of knex's migrations table met at once, the
  second was refused the name of the table's id sequence, or told
  `type "knex_migrations" already exists`, and stopped its start; it now
  waits for the other copy, as when it finds the table made.
- Two copies started together on one MySQL database, with a user to seed,
  both come up. When both wrote that user at the same moment, MySQL ended
  one to break the deadlock, and that copy stopped its start: "Deadlock
  found when trying to get lock". It now writes again, and finds the user
  made. So does a copy that adds an address to a seeded user.
- A sign-in link goes to the address the account holds, whatever spelling
  was typed: `MOCHA@` asked for `mocha@`'s link, and the link went to
  `MOCHA@`, which a mail host may keep as another mailbox. An address no
  account holds goes out as typed, without the spaces around it.
- An account handed over by a verification link opened in another
  browser has the handover in its own history: the event was written
  against no account.
- An email change confirmed after another account took the new address is
  told in words: "An account already uses this address" over a confirmed
  one, the change made over an unconfirmed claim that yields, as to every
  proof of the mailbox, and "try again later" over one that does not yet.
  It answered "An error occurred".
- A public path refused at the start is told an entry to write only when
  that entry starts; otherwise the real reason, at once. `*.js` was told
  to write `/*.js`, and the start stopped again on what it said to write.
- Behind the nginx sidecar example and the nginx recipe, a client over
  the limit of wrong tokens gets Authwall's `429` with its `Retry-After`,
  and a header Authwall cannot read its `400` or `431`, as behind Caddy.
  nginx answered each with its own `500 Internal Server Error`, now left
  for a failure of Authwall; a config copied from them takes the new
  `auth_request_set`, `error_page 500` and `@authwall_other` lines.
- Behind Authwall and the nginx recipe, with `AUTHWALL_WEBSOCKETS=true`,
  a WebSocket opens to the app. Authwall took it and nginx sent the app
  a plain request, so no socket ever opened. The apps behind the nginx
  and Caddy recipes, "Several apps, one sign-in" too, get the scheme,
  host and port Authwall saw, and the client's address first in
  `X-Forwarded-For`: each put its own view of Authwall's connection
  there, so behind a TLS terminator an `https://` visit reached the app
  as `http`, and behind Caddy every client had Authwall's address. The
  nginx sidecar example names the line that takes the scheme from a
  terminator in front, `$browser_scheme`, and tells Authwall the host
  with the port the browser wrote. A config copied from them takes the
  new lines.
- With `AUTHWALL_COOKIE_DOMAIN`, a page of an app under it opens a
  WebSocket of its own host, as `notes.myapp.test`'s page one of
  `notes.myapp.test`; only a page of `AUTHWALL_PUBLIC_URL` could, so the
  apps beside it had none. A page of one app is still refused a socket
  of another.
- Access rules whose deny lists take away every allowed entry, as
  `corp.test` both allowed and denied, stop the start, naming the entries.
  The start came up healthy, and everyone was told "Email domain is not
  allowed".
- A verification code typed after the same mail's link verified the
  address lands on "Email verified", as a right code does. It was
  answered "No unverified email found".
- The profile shows each address and its label in its row on any screen.
  An unconfirmed address's row, with Unverified, Verify, Change and
  Remove, cut the address to nothing and laid Unverified over "Email" at
  every width; on a 320 px phone Remove went past the window, cut to
  "Remo", and Upload photo lay over the name. A row's badge and buttons
  now go under its text when they would cut it, and an address wider
  than its row wraps, shown whole; a token label or a browser name ends
  in an ellipsis, the whole one in its tooltip. The sessions and tokens
  lists hold the same way, a long IPv6 address breaking across lines. A
  theme copied from an earlier `spa.html` keeps the old rows until it
  takes the new `item-body` and `item-actions` markup and styles.
- The profile names a linked Google, GitHub or other provider's account by
  its address there, as the provider gave it at the last sign-in. The row
  read the number the provider keeps for the account,
  `109876543210987654321`, which its owner never sees: with two Google
  accounts nobody could tell which one was connected, or which one
  Disconnect removes. An account whose provider gave no address keeps its
  number, and so does one linked on 1.17.3 or earlier until its owner next
  signs in with it. `GET /auth/status` sends the address as
  `provider_email`. A theme copied from an earlier `spa.html` shows the
  number until it takes the new `connection-value` line.
- Signed in through the nginx or Caddy sidecar, a person is on the page
  asked, its query too. The recipes built the way back from the path
  alone, not encoded for a query: `/files/Tom&Jerry.pdf` came back as
  `/files/Tom`, `/search?q=books` as `/search`. `/auth/sidecar` now names
  the address to send the browser to, sign-in or the verify page, in
  `X-Auth-Redirect`, and the recipes redirect to it.
- One Authwall for several apps under `AUTHWALL_COOKIE_DOMAIN`: a sign-in
  begun on the wiki by a mailed link or a provider lands on the wiki's
  page, where it landed on the same path of `AUTHWALL_PUBLIC_URL`'s app.
  A sign-in may come back to any host under the cookie domain, which the
  session cookie reaches already; a host outside it never.
- A sign-in with Facebook lands on the page it was asked for, with no
  `#_=_` after its address. Facebook adds that to its return, and a browser
  keeps it over a redirect: `/notes` opened as `/notes#_=_`, and an app that
  reads its page from the fragment had no such page. The address ends in a
  bare `#` now; a page asked for with a fragment keeps it.
- Two removals of an account's ways in at the same moment, from two
  browsers, a provider disconnected or the address removed, can no
  longer both go through: one is refused, as when it comes second, and
  the account keeps a way in. On PostgreSQL and MySQL each counted the
  other's way as still there, and both deleted.
- A password reset by mail is no longer undone by a change that was in
  flight: a change writes only over the password it proved, and one that
  proved a password no longer there is refused, "The password changed
  meanwhile: sign in again", its browser signed out. A change made with a
  leaked password, still hashing when the reset committed, wrote after it:
  the password was the attacker's, and their browser stayed signed in. Of
  two changes on two devices at once, one device read "Password updated."
  for a password the other had replaced.
- A profile photo from a phone is saved standing, as the preview showed it:
  it is turned by its EXIF Orientation before the crop. A photo tagged 6 or
  8 was saved lying on its side, one tagged 3 upside down.
- A profile save refused once its photo was read keeps the photo it had,
  refused for a wrong or missing current password, a first password not
  confirmed, no confirmed address or a password changed meanwhile. The
  new photo replaced the old one at its address, with no
  `avatar_updated` event, and a photo removed in such a save lost its
  file while the profile kept its address. A refused save leaves nothing
  in `data/uploads`, where a file that is no image left an empty folder,
  and a photo removed takes its folder along.
- Active sessions lists only the sessions that still sign someone in. An
  ended one, its expiry passed or its days from the sign-in run out, stayed
  in the list with a Revoke button until the prune deleted its row, a day
  later by default and never with retention 0.
- An address added, or a change of address confirmed, in two browsers at
  the same moment, by one account or by two, no longer ends in "An error
  occurred" in one of them: it is told in words why, as when it comes
  second, "Email already registered" or "An account already uses this
  address". The unique index stopped the second write, and on MySQL 5.7
  two changes of address deadlocked.
- A partitioned copy of the session cookie, written by a script in Chrome,
  is erased: the page opens. It stayed, and every page under its path
  redirected to itself until Chrome stopped on "too many redirects". The
  erasers of a cookie sent twice go out in answers under nginx's 4 KB, a
  copy left refused with the way out; a deep host name got nginx's 502.
- A sign-in or a connect with a provider from two browsers at the same
  moment, or two sign-in links to a new address opened at once, no longer
  ends in "An error occurred" in one of them: it signs in to the account
  the other made, or is told in words, as when it comes second. The unique
  index stopped the second write, and on MySQL two first sign-ins
  deadlocked.
- A start refused for an allow list or a strict cookie names turning flows
  off only with the `AUTHWALL_FLOWS` that does it, tried first, and only
  when that starts. With the flow the only one listed, following "disable
  the email flow" emptied `AUTHWALL_FLOWS`, which turned the same flow on
  again, and the start stopped with the same words; with `AUTHWALL_FLOWS`
  unset, the words never said what to write.
- A request offering an upgrade other than a WebSocket, as `h2c` from
  Java's HttpClient or `curl --http2`, gets the app's answer. With
  `AUTHWALL_WEBSOCKETS` on it went to the WebSocket handler, which closed a
  token's request unanswered and refused an anonymous one on a public path;
  with it off it reached the app still asking to switch, and an app serving
  WebSockets answered 400. The caller's `Connection`, `Upgrade` and the
  headers `Connection` names no longer reach the app, as the app's no longer
  reach the caller; a name in `Connection` never takes off a header Authwall
  sets, nor `Content-Length` or `Transfer-Encoding`, which frame the body,
  nor `Host`, which proxy mode passes on as the caller sent it.
- A WebSocket's upgrade reaches the app with `Connection: Upgrade` alone:
  the caller's `Keep-Alive`, `Proxy-Connection` and the headers its
  `Connection` names stay with Authwall, as over HTTP. The upgrade went
  on with the caller's `Connection` as written, and a next hop that
  honours it, as Caddy does, takes off every header it names,
  `X-Auth-User` and `X-Forwarded-For` too.
- A sign-up whose address must be confirmed lands on "Check your email",
  where the mailed code goes, whatever page it came from, and the code
  brings the person back to that page. Opened from a page of the app, by
  the form or a provider, it went back to the page at once: the person was
  held there on "Verify your email", with no place for the code, and Send
  answered "Verification email already sent. Please wait." Send on that
  page, and an address added there, keep the page too; the code ended on
  "Email verified!".
- A MySQL or PostgreSQL server set by its administrator for every app on
  it keeps people signed in: Authwall's own connections drop
  `NO_BACKSLASH_ESCAPES` from MySQL's `sql_mode`, and set PostgreSQL's
  `DateStyle` to ISO and `standard_conforming_strings` on; the server, the
  database and the role keep their settings. With the first two nobody
  stayed signed in, each sign-in landing on sign-in again; with the third
  the start stopped. Copies started together on a MySQL server whose
  messages are not in English all come up, where one stopped.
- An email change asked again ends the earlier one still in flight: its
  approval and its link are refused. A change to a mistyped address kept its
  link for 30 minutes after the owner asked for the right one, and whoever
  read that mailbox could move the account to their address.
- A gateway's check at `/auth/sidecar`, a page or one of its files writes
  no sessions row: a browser's session starts at `/auth/status`, where
  its form token is handed out. Every request under `/auth` started one,
  and a visitor not signed in spent a row, and its id, on each check of
  each file of a page.
- A request that only reads, as a health probe or `/auth/status`, no
  longer checks the open WebSockets: a request that may end a credential
  does, a `POST`. Each read under `/auth` ran a check of every open
  socket, so a load balancer polling `/auth/health` kept the database
  asking about all of them. A provider's return still checks them, as
  it is done: the one read that ends a session, the one its sign-in
  replaces, or an account, a pending one whose address it takes.
- Sign-in and sign-up go on however many sessions rows were ever written:
  `sessions.id` is a `bigint` on MySQL and PostgreSQL. Its integer ran
  out at 2,147,483,647 on PostgreSQL and 4,294,967,295 on MySQL, and then
  nobody could sign in or sign up, with a bare 500, while `/auth/health`
  answered 200. The first start after the upgrade rewrites the sessions
  table once.
- A signed-in page on a database that allows fewer connections than a copy
  opens, up to 10, waits for one the copy holds. The next connection was
  turned away and the request failed at once: its page went to the sign-in
  page as if the person had signed out ("Acquire connection error"). The
  docs of `AUTHWALL_DB` say how many a copy opens.
- A public page opens for a person signed in while the database is away or
  does not answer, as it does for a stranger, and `/auth/sidecar` admits
  it. The session was read before the path was looked at: for a page that
  needs no sign-in, the person waited without end for a database that did
  not answer, and got an error with one that was gone. A public path now
  asks nothing of the database: a request for one is no use of the
  session, whose last use on the sessions page stays where it was, and a
  personal access token sent along is not checked. A wrong one was
  answered 401 there; it never reaches the app, as before.
- On SQLite, a save the database refuses as it commits, while a backup or
  a report reads the file for more than five seconds, fails alone, and the
  requests after it are answered. Every sign-in after it answered "An
  error occurred", nothing written meanwhile was kept, and other programs
  found the file locked, until Authwall restarted.
- Sign in with GitHub keeps every address GitHub lists as verified, its
  primary as the account's primary, as docs/oauth-providers.md says; a
  connect confirms the account's own pending copy of any of them. Only
  the first was kept, so a sign-in link to the second made a new, empty
  account.
- The sign-in form shows "Forgot password?" only where a reset can be
  asked, with a mailer. Without one it led to a reset form that ended in
  "Password reset is disabled".
- An empty `AUTHWALL_SES_REGION`, `AUTHWALL_CONFIRM_EMAIL` or
  `AUTHWALL_MAGIC_LINK`, as an env file's blank line passes, is the
  default, as docs/config.md says of every variable: the region was
  empty and no mail left, the other two went off with a warning. A
  deployment with such a blank line gets the default at its next start:
  the confirmation or the magic link comes on where a mailer is set.
- A start refused for a confirmation nobody is sent names the mailer
  where there is none: "there is no mailer to send it: configure a
  mailer (AUTHWALL_MAILER)". It named a mode of AUTHWALL_CONFIRM_EMAIL,
  which was refused in its turn, "requires a configured mailer".
- The profile offers "Verify →" on an unconfirmed address only with a
  mailer. Without one its Send was answered 404: the route that mails a
  verification is not mounted.
- A provider that is off keeps its row in the profile, with no
  Disconnect, and the confirm view offers no sign-in again with it: both
  were answered 404, its routes are not mounted. With no other way, the
  confirm view says the account has nothing to confirm with, where it
  stood empty.
- Removing an account with no password counts a linked provider as a way
  to confirm only while it is on. One that was off was asked for as the
  second way, and the account could not be removed.
- The documentation's search box shows its ✕ only while there is
  something to clear: words in the box, or words highlighted on the page.
  It stood in the empty box, on every page.
- A search of the documentation typed before its index has arrived
  shows the results of the words in the box. It could show those of its
  first letters, whichever answer came last, or show results in a box
  just cleared.
- Code in a result of the documentation's search reads as on the page,
  `mkdir -p data && sudo chown` and `Authwall <noreply@myapp.test>`: it
  read `&#x26;&#x26;` and `&#x3C;`, and a search for `&&` or for
  `AUTHWALL_<PROVIDER>_CLIENT_ID` missed every code block. A search for
  `amp` no longer shows a `&` beside it as `&amp;`.
- The changelog's links in the documentation site lead to their pages:
  `docs/errors.md` and `docs/deployment.md#database` were read from the
  site's folder, not the changelog's, and led nowhere. `bin/build-docs`
  stops on a link of the built site that leads nowhere, to a page, an
  anchor or from a diagram, and lists them by page.
- Every text of the documentation reads at 4.5 to 1 or more in both
  themes, and the sidebar's chevrons at 3 to 1: the faintest grey (a code
  block's language, a list's numbers, the › of a search result), a chosen
  result's grey, the colours and comments of code, and a diagram's label
  in the dark theme. The faintest grey read 2.3 to 1 on a chosen result,
  and the orange of code 3.2.
- A screen reader is told what the documentation's search found ("64
  results, the first 40 shown", "No matches"), which result the arrows
  chose, and that Copy copied or failed. It was told nothing: the results
  came silently, and Enter opened a row it never named.
- Escape in the documentation's search, started by a character typed on
  a link, empties it and takes the focus back to that link: a key
  pressed by mistake costs one key more. The focus was left in the
  header.
- A wide table of the documentation is reached by Tab in every browser,
  Safari too, and its arrow keys scroll it; a screen reader names it by
  the heading above it. In Safari a table wider than a phone could not be
  scrolled from the keyboard.
- The documentation's single page keeps the sidebar's link to
  `AUTHWALL_WEBSOCKETS` and to `AUTHWALL_PERSONAL_ACCESS_TOKENS` when a
  search finds them; both vanished while their sections stood there.
- The documentation's search finds code as it is written, and marks it:
  `image: caddy:alpine`, which it indexed as `image : caddy:alpine` and
  could not mark across the words of a code line, and `$remote_addr`,
  whose `$` it read as an anchor. `^` and `!` are anchors only before a
  term, and `$` only after it.
- The documentation draws its diagrams with Mermaid 13.0.0, the version
  they were checked with, and with that version's file alone: the browser
  refuses any other the CDN may serve. Mermaid runs under its strict
  security; the diagrams' links still lead to the pages. It loaded
  whatever Mermaid 11 the CDN held that day, and let a diagram's labels
  carry HTML and its clicks run script.
- A mail with no address to go to is no longer reported as an error.
  With a mail service on, a sign-up with no address (by a username, or
  with a provider that gives none), a password change of such an
  account, and a sign-in of an account whose only address is not
  confirmed each left `User user_id=… has no associated email` in the
  log and an event in Sentry.
- A `retention` period that reached back past the first date the
  database takes, as 1,000,000 days on MySQL, 3,650,000 on PostgreSQL,
  or a history of a billion days on any, made every prune fail, the
  error reported every hour; a long `ended_days` stopped it before the
  sign-in history and the day logs, which were never deleted again. Such
  a period now keeps what it covers, and the other kind goes by its own
  period.

### Dependencies

- All dependencies at their latest on 2026-12-31: `@sentry/node` 11.30,
  `axios` 1.23.0, `sharp` 0.35.6, `mysql2` 3.27.0, `nodemailer` 11.4.1,
  `@vbarbarosh/type-helpers` 0.4.1. `npm audit` of production finds
  nothing high (`minimatch` 11.0.31, GHSA-3924-r96c-gp9w and
  GHSA-p9q2-3w37-w9wr). Two moderate findings stay, in code Authwall
  never loads: `axios` 1.21.1, which `@vbarbarosh/node-helpers` brings
  (GHSA-26pv-57r2-4g6r), and `glob` 14.0.9, which `@sentry/node` brings
  (GHSA-ph72-6qx5-m2gq).
- `@vbarbarosh/node-helpers` 3.80.3, which brings `axios` 1.21.1 in place
  of 1.20.0: `npm audit` failed for that one, GHSA-6746-99mh-37fc, and a
  release would have been refused. Authwall never loads that copy.
- `proxy-addr`, which Authwall requires itself, is in `dependencies`,
  at 2.0.8 as before: it came only with `express`, and an `express`
  that dropped it would have stopped the start.
- From 3.26.0 `mysql2` takes MySQL 8's public key for the password from
  a connection without TLS only when told to, and Authwall did not start
  on the database of the shipped `docker-compose.yaml`. `knexfile.js`
  tells it to, as every earlier `mysql2` did by itself: a deployment
  without TLS to its database starts as before.
- No install script of a dependency runs: `allowScripts` in
  `package.json` denies all five. npm 11 ran them with a warning at
  every install, npm 12 blocks them with one. Authwall needs none:
  `bcrypt` and `better-sqlite3` load the binaries they ship for Linux,
  macOS and Windows on x64 and arm64, `ssh2` and `cpu-features` come
  with `@vbarbarosh/node-helpers` and are never loaded, and `fsevents`,
  `nodemon`'s on macOS, ships its own binary. The image's build stage
  and the CI tests install no compiler any more. A dependency whose
  install script has no decision in `allowScripts` stops the image
  build, where it ran with a warning.
- The image is built on Node.js 26.15.1 and Alpine 3.25.1, the newest
  `node:26-alpine`.
- `@mdn/browser-compat-data` 8.1.14, for the tests alone: MDN's table of
  what each browser knows since when. The sign-in page is checked against
  it for the oldest browsers `.browserslistrc` names.
- Mermaid 13.0.0 draws the documentation's diagrams; it was Mermaid 11.
  They keep their colours and their arrangement; the lines now turn at
  right angles, and a line's words sit in a tag. Its file is a quarter
  smaller.

## 1.17.3

### Security

- A seed no longer joins the account that holds its address unconfirmed:
  anyone can sign up with anyone's address. It takes the address from that
  account, as a sign-up takes one nobody confirmed in time, but at once, and
  makes its own user with the seed's password. A confirmed address still
  names the user.
- A seed no longer joins the account found by its username alone: with
  sign-up open, anyone can take a username before the seed runs. An account
  holding the seed's username and none of its addresses confirmed gets none
  of them, and the log says `seed_user_left_alone`: rename or remove a
  stranger's; to your own, add the address from its profile.
- A failing query's error, in the log and in Sentry, no longer carries the
  values bound to it: a session id, a CSRF token, an IP, an email. It names
  the query, with placeholders, and the database's reason.

### Changed

- With `AUTHWALL_SIGN_UP=off` the sign-in page no longer says registration
  is closed: it only leaves out the **Create one** link.

### Fixed

- Two sign-ups for the same new username or email at the same moment, on
  PostgreSQL or SQLite, answer the slower one "Identity already exists", as
  on MySQL; it got "An error occurred", and the error went to Sentry.
- A sign-in by a magic link or its code, by a provider, or a sign-up reached
  from the sign-in page lands on the page it was asked for (`return`), as the
  password form always did; each landed on `/`.
- Two copies seeding the same user at the same moment, on one fresh
  database, no longer leave a second, empty user: the slower one keeps
  nothing and takes the user the other made, and only one of them logs
  `Created user`. A seed that adds an identity to a user already there logs
  `Added identities`; it said `No changes`.

## 1.17.2

### Fixed

- The image is built again: 1.17.1's build stopped at
  `bin/password-hash`, which the files sent to the build left out.

## 1.17.1

### Security

- With `AUTHWALL_SIGN_UP=off`, a magic-link request is answered before the
  account lookup and the mail, so neither tells who has an account; a failed
  mail is logged. A repeat within the cooldown costs the same bcrypt work as
  a fresh request, so it does not show that someone asked a minute ago.

### Added

- `AUTHWALL_SEED_FILE`: the seed users from a CSV or JSON file instead of
  `AUTHWALL_SEED`, each password kept as its bcrypt hash; both set stops
  startup. A CSV's header row names its columns; a missing or unknown column,
  a plain password or a bad hash stops startup.
- `bin/password-hash`, formerly `bin/bcrypt`, makes such a hash, and the image
  has it: `docker run --rm vbarbarosh/authwall bin/password-hash '…'`.

## 1.17.0

### Breaking

- `AUTHWALL_TRUST_PROXY` is written in words: `none`, `hops/N`, a comma list
  of addresses, subnets and presets, or `any`. Unset is still `hops/1`. The
  earlier values stop startup with their replacement: `false` and `0` are now
  `none`, a number `N` is `hops/N`, `true` is `any`. A bad list entry stops
  startup too, naming the variable.
- Startup refuses an email allow list (`AUTHWALL_ALLOWED_EMAILS`,
  `AUTHWALL_ALLOWED_DOMAINS`) with the email flow on and
  `AUTHWALL_CONFIRM_EMAIL_REQUIRED=false`: a typed address would pass the
  list unverified.
- A WebSocket follows the account's verification as pages do: a session
  confirmed elsewhere opens one at once, and an open one, a session's or a
  token's, closes within the lease once its account loses verification or is
  refused by the access rules.
- A session ends 30 days after sign-in, however often it is used, as the
  browser's cookie always did: a copied cookie no longer outlives it. A
  reloaded session re-issues its cookie with the configured attributes and
  that deadline. Sessions older than 30 days end at the upgrade.
- A revoked session stays revoked: a request that loaded it before the
  revocation no longer writes its row back when it ends.
- The proxy recipes and the root `docker-compose.yaml` set
  `AUTHWALL_TRUST_PROXY: none`, as the direct recipe does: Authwall is
  published there with no proxy in front, so a client's `X-Forwarded-For` is
  not its address. The recipes say `hops/1` once a TLS terminator is in front.
- The upstream no longer gets a client's `X_Forwarded_*` or `X_Real_IP`
  (underscore spellings), `Forwarded`, `X-Original-URL`, `X-Rewrite-URL`,
  `X-Original-Host`, `X-Host` or a vendor client-address header
  (`X-Client-IP`, `True-Client-IP`, `CF-Connecting-IP`,
  `X-Cluster-Client-IP`, `X-ProxyUser-Ip`), in either mode, over HTTP and
  WebSockets.
- A pending address yields to its owner: a magic link or a provider that
  vouches for it takes it from another account that has another way in, the
  mailed confirmation link offers *Not my account*, and a pending address
  nobody confirmed within the confirmation window no longer blocks a sign-up,
  an added address or an email change.
- Connecting a provider that vouches for an address still pending on the
  account confirms it, and makes it the primary if there was none.
- Access rules hold existing sessions and tokens, not only new sign-ins: after
  a restart that adds a rule refusing an account, its sessions are sent to
  sign in, its tokens get 403 and its WebSockets are refused. They stay
  stored, and work again once the rule is removed.
- A sign-in or sign-up from the SPA lands on its `return` once: the page no
  longer fetches the landing before it opens it. A `return` on a subdomain of
  `AUTHWALL_PUBLIC_URL`'s host now works from the sign-in form and the SPA;
  the sign-in page's `form-action` lists those subdomains.
- A Facebook address is stored pending, never verified: Facebook does not say
  it confirmed it. A new account gets Authwall's confirmation link with the
  welcome, and the address counts once it is opened. With an allow list and
  Facebook, an unset `AUTHWALL_CONFIRM_EMAIL_REQUIRED` resolves to enabled, so
  the sign-in waits at confirmation, and `false` refuses to start. Connecting
  Facebook from the profile no longer adds its address.
- `AUTHWALL_MAGIC_LINK` is enforced: `link` issues no code and refuses one,
  `code` refuses the link. `link_and_code` works as before.
- The proxy answers 400 to a request target with `#` or one not in origin
  form, before any auth decision.
- `/auth/sidecar` reads the path from `X-Original-URI` or `X-Forwarded-Uri`;
  when both arrive and name different paths, the request is protected.
- The upstream gets `X-Forwarded-For`, `-Host`, `-Proto` and `-Port` set by
  Authwall in proxy mode, and none in direct mode. A client's own
  `X-Forwarded-*` and `X-Real-IP` never reach it. `X-Forwarded-For` is the one
  address Authwall resolved, not the chain; on a WebSocket upgrade
  `X-Forwarded-Proto` is `http` or `https`, no longer `ws` or `wss`.
- Under email access rules, every sign-in checks every verified address the
  account holds, as username sign-in already did. An account that holds an
  address the rules refuse, such as one outside an allow list, can no longer
  sign in by any method.
- A confirmation link opened outside a browser signed in to its account
  hands an account whose only way in is its password to whoever presses its
  page's button, a page that says so first: every session and token ends,
  the password stops working, and that browser sets a new password. An account with a linked provider or a confirmed
  address is not handed over: the link asks to sign in first. In a browser
  signed in to the account nothing changes.
- The session cookie is `authwall.sid`, no longer `connect.sid`: every
  browser signs in once after the upgrade. The app behind Authwall never
  receives it; behind nginx or Caddy, add the cookie filter of the sidecar
  examples.
- The mailed links (the magic link, the confirmation link, the email-change
  approval and the new address's link) act only on a `POST` to their path
  plus `/open`, with the token and the CSRF token. A `GET` of the link serves
  a page that names the address and changes nothing; links in mails already
  sent open that page.

### Upgrading

- Running Authwall from source needs Node 26 (`engines`); the Docker image
  carries its own.
- Eight migrations: `utf8mb4_bin` on the magic-link, reset, verify and
  email-change token tables (MySQL), one OAuth account per provider per user,
  the primary address, confirm codes, and the email-change approval token.
- The OAuth migration adds a unique index and fails if a user already has two
  accounts of one provider. Find them first:

  ```sql
  SELECT user_id, type, COUNT(*)
  FROM user_identities
  WHERE type LIKE 'oauth%'
  GROUP BY user_id, type
  HAVING COUNT(*) > 1;
  ```

- Existing accounts get a primary address: their first verified address on
  record.

### Security

- A `#` in the request line no longer makes a public path an anonymous route
  to any file; public paths are judged on the raw target, in the sidecar too
  (AW-22).
- Public and optional-auth paths refuse `..;` segments and percent-encoding
  that survives one decode, such as `%252e` (AW-03).
- On MySQL, a magic-link code works only for the exact address it was sent to;
  addresses and token hashes compare byte for byte (AW-23).
- A password reset kills pending email-change and verify links; a password
  change does the same and revokes personal access tokens; an email change or
  removal kills the account's other change links (H-01, M-05, AW-27).
- One account per OAuth provider per user. A provider that does not use the
  primary address, or a connect from a borrowed session, waits until the owner
  confirms with a code to the primary address or the password (AW-24).
- Changing the email needs the current primary address's approval before the
  new address gets its link.
- Codes: 10 wrong per address per hour, 20 per IP per 15 minutes, across all
  codes of an address; a code works only in the browser that asked for it
  (AW-02, AW-36).
- Sidecar mode: a client's `X-Original-URI` can no longer name a public path
  for a private request behind Caddy (H-02).
- Sentry: the signed session cookie no longer reaches it; span URLs, query
  strings and the Referer are scrubbed like event URLs.
- An account that holds a denied address no longer signs in through another
  address, a linked provider or a magic link; email and password answers as a
  wrong password (AW-28).
- A stranger who signs up with someone else's address no longer gets in when
  its owner clicks the confirmation link: the account becomes the owner's
  (AW-25).
- A client that drops its connection while a WebSocket upgrade is being
  authenticated no longer ends the process (AW-30).
- An open WebSocket ends with its credential: revoking the session or token,
  signing out, a password reset or change, or removing the account closes it
  at once; a revocation made elsewhere closes it within
  `websockets.recheck_seconds`, 30 by default (M-04).
- An upstream that drops its connection after its headers no longer ends the
  process: that answer is cut short, and the next request is served (AW-76).
- A mail scanner that fetches every link in a message no longer signs it in,
  approves an email change for whoever asked, or takes over an account from
  its confirmation link: each link opens a page, and only its button acts
  (AW-78, AW-11).
- A confirmation link opened in another browser says, before its button is
  pressed, that the account will change hands: its password stops working,
  every browser signed in to it is signed out (AW-79).
- A borrowed session can no longer swap the account's address: removing a
  verified address asks "confirm it is you" first, as do disconnecting a
  provider, creating a token, setting a first password and removing the
  account (AW-77, AW-04).
- A confirmation no longer covers every action for ten minutes: it is spent
  by the one that asked for it, so a borrower at a confirmed session cannot
  link a provider in the owner's name (AW-81).
- The owner hears of a new personal access token, of a removed verified
  address (the mail goes to that address) and of the account's removal
  (AW-92, AW-40).
- Signing in right after signing out, or after a password reset, no longer
  fails with "Invalid CSRF Token": the sign-in form takes the token of every
  status answer (AW-31).
- The app behind Authwall no longer receives Authwall's session cookie,
  over HTTP or a WebSocket, nor an old `connect.sid` Authwall signed; an
  upstream built on Express keeps its own `connect.sid` (AW-19).
- A form of `/auth` posted by hand with a field that is not text (a
  number, `true`, a list or an object) is refused with "Every field must be
  text". It reached string methods and bcrypt and answered "An error
  occurred" with an exception for Sentry, or saved a display name as
  "[object Object]" (AW-41).
- A request carrying the session cookie twice is decided by neither copy,
  in every mode: a script of the app could write another session for a
  path of its own, which the browser sent first, and the app got that
  account. Authwall erases every copy but its own and opens the page
  again, so the person goes on as themselves; a form, a page more than four
  parts deep or a WebSocket is refused (AW-131).
- Every limit counts an IPv6 client by its `/64` network, and an address
  written with a port by the address alone: a new address of the same
  network, or a new port behind a proxy, was a fresh count, so password
  guessing from IPv6 was never stopped (AW-07).

### Added

- A primary address per account, shown with a badge in the profile.
- "Confirm it is you": a code to the primary address, the password, or a
  fresh sign-in with a linked provider. It is asked before connecting a
  provider that does not use the primary address, changing the email of an
  account without a primary, removing a verified address, disconnecting a
  provider, creating a personal access token, setting a first password and
  removing the account. A confirmation covers the action that asked for it,
  once, within ten minutes. The ask mails the code to the primary address.
  Removing the account takes two different ways (the password, the code, a
  linked provider) when the account has two.
- Changing the email from the profile.
- `AUTHWALL_SIGN_UP=off` closes sign-up: the sign-up form, a magic link or
  code for an address with no account, and a first OAuth sign-in make no
  account, and the sign-in page says registration is closed. `AUTHWALL_SEED`
  still creates its users. Unset, sign-up stays open.

### Recipes

- Direct: `AUTHWALL_TRUST_PROXY: none`, so a client's `X-Forwarded-For` is
  not trusted (M-08).
- Caddy sidecar: starts again; its `redir` lines lacked a matcher (AW-16).
- nginx sidecar: the sign-in redirect keeps the path encoded (AW-15), the
  auth check sets `X-Forwarded-For` (AW-18).
- Both sidecars: the bearer token stops at the proxy (AW-17).

### Dependencies

- All dependencies at their latest on 2026-11-15; `@sentry/node` 11,
  `dotenv` 18, `markdown-it-anchor` 10, `nock` 15, `express` 5.3,
  `@vbarbarosh/type-helpers` 0.4, `@vbarbarosh/node-helpers` 3.80.1, axios
  1.21.1; `npm audit` clean (follow-redirects 1.16.3, GHSA-mrwp-f3q8-3g9p).
- `@vbarbarosh/express-helpers` removed, and the deprecated `cuid` with it;
  Express's "Promise-like handlers" warning is gone.
- `http-proxy-middleware` removed: Authwall drives `httpxy`, the engine under
  it, directly. `micromatch` and `braces` leave production, and with them
  GHSA-vfj7-8cjw-p6xm, which has no patched `braces`.
- CI actions on their Node 24 majors; Node 26, the LTS since 2026-10, in
  the image (`node:26-alpine`), in CI and in `engines`.
- `body-parser` 2.4.0 and `multer` 2.5.0 close GHSA-27r3-jxmh-p828 and
  GHSA-q7qp-rjg7-q26m, two high advisories of 2026-10; `npm audit` is clean
  again.

## 1.16.0 and earlier

Released before this file; see the git log between the tags.
