# Security model

This page describes how Authwall protects the app behind it and the accounts it
manages. For the environment variables referenced here, see the
[configuration reference](config.md).

## The `X-Auth-User` trust boundary

Authwall's core guarantee: the upstream app can trust the `X-Auth-User` header.

- **Incoming `x-auth-*` headers are stripped.** Before any request is proxied,
  Authwall deletes every `x-auth-*` header it received from the client. A client
  cannot smuggle `X-Auth-User: admin` through Authwall.
- **Authwall sets `X-Auth-User` itself**, to the signed-in user's id, only on
  authenticated requests: over HTTP, those that are not for a
  [public path](config.md#authwall_public_paths); every WebSocket, on any path.
  `AUTHWALL_SET_HEADERS` or `AUTHWALL_UNSET_HEADERS` naming it stops the start.
- An unauthenticated request reaches the app only on a public or optional
  path, over HTTP, and never with `X-Auth-User`; on any other path it is
  refused or sent to sign-in, so a request with `X-Auth-User` is always one
  Authwall vetted.
- When [personal access tokens](config.md#authwall_personal_access_tokens) are
  enabled, a valid `Authorization: Bearer ...` token is another way to establish
  the same upstream identity. Authwall validates the token, strips the bearer
  credential, and forwards `X-Auth-User`. In sidecar mode the reverse proxy
  strips it, as both sidecar recipes do. Only a token of Authwall's own form,
  `awp_…`, is Authwall's: any other `Authorization`, the app's own bearer
  token or another scheme, reaches the app untouched and the session
  decides, over HTTP and WebSockets alike. Both sidecar recipes drop only
  that token before the app, once Authwall has checked it.
- Email-verification enforcement (`AUTHWALL_CONFIRM_EMAIL_REQUIRED`) applies to
  bearer tokens too: a valid token whose owner has no verified email is rejected
  with `403 Email verification required`.
- When [`AUTHWALL_WEBSOCKETS`](config.md#authwall_websockets) is enabled, the
  same guarantee extends to upgrades: browser clients authenticate with the
  signed session cookie plus a same-origin `Origin` check, and non-browser
  clients can authenticate with an `Authorization: Bearer` personal access
  token. An upgrade needs one of the two on every path: public and optional
  paths admit guests over HTTP only. Authwall strips inbound `x-auth-*`
  headers, removes its own bearer token before forwarding, and sets
  `X-Auth-User` itself, on a public path too.
- Behind a gateway that only asks Authwall (`/auth/sidecar`), Authwall is
  not in the request's path: what its own proxy does to a request and to a
  socket is the gateway's to do. Both sidecar recipes pass no upgrade on,
  a WebSocket's or another: Authwall would decide on the first request
  alone, nothing would check the page's `Origin`, an open socket would
  outlive a sign-out, and after an upgrade to `h2c` the app would read
  what no gateway looked at. A gateway of your own that passes WebSockets
  on has the `Origin` and the sign-out to see to itself: Authwall's
  answer is about the person alone. Both recipes drop, by their names,
  the headers the proxy drops before the app. Caddy drops every other
  `X-Auth-…` and `X-Forwarded-…` header a client sends as well, by their
  prefixes, as the proxy does; nginx cannot drop by a prefix: it drops
  the names an app or another gateway uses, as `X-Forwarded-User` and
  `X-Auth-Request-Email`, and behind it the app takes the user from
  `X-Auth-User` alone.

For this guarantee to hold, the app must be reachable **only** through Authwall.
If the app is also exposed directly, a client can reach it without Authwall and
forge the header itself.

## Sessions and cookies

Sign-in state is kept in a server-side session; the browser holds only an
opaque session id, in the `authwall.sid` cookie, or the one
[`AUTHWALL_COOKIE_NAME`](config.md#authwall_cookie_name) names for a second
Authwall on the host name. A browser's session starts at its first
`/auth/status`, where the pages get the token their forms send back; a
gateway's check, a page or one of its files starts none, and writes no
sessions row.

A stranger can start sessions without end: each `/auth/status` read with
no cookie, each provider sign-in started and each post refused for its
token keeps one, and the rate limits below count a post only after its
token is checked. From one address, rate limiting on or off, that was
55,000–100,000 rows a minute on a small server, 34–56 GB over the two days
a row was kept. So strangers' sessions stop at 1,000,000: every minute,
the ones unused the longest go, whatever the
[retention](config.md#retention) says. A flood then holds the cap and at
most a minute more, about 200 MB on SQLite and 220–280 MB on MySQL or
PostgreSQL. Under a flood at full speed a row lasts until a million newer
ones are written, 10–18 minutes there: a sign-in page left that long
unused [takes a new session](#csrf-protection) as its form goes. A
post refused before its browser has a session, which asks to be told its
refusal as the pages' own posts do, writes none.

- The app behind Authwall never receives that cookie, nor any other whose
  name starts with `authwall.`, another Authwall's on the host name: Authwall
  drops them from every request and WebSocket it forwards, in proxy and in direct mode, and
  the nginx and Caddy sidecar examples drop it too. nginx's pattern removes
  one copy, so `/auth/sidecar` refuses a request that carries the cookie
  twice, as a script of the app can make the browser send it. The app learns
  who the user is from `X-Auth-User` alone.
- Nor can the app set it: Authwall drops from the app's answers, a
  WebSocket's too, every `Set-Cookie` the browser would send back as
  `authwall.sid` or another `authwall.` cookie, whatever its `Path` or `Domain`, and logs
  `upstream_session_cookie_dropped`. One answer of an app page cannot put
  another session in the browser, or end it; the app's other cookies pass.
  Behind the nginx and Caddy sidecar examples the app's answer goes to the
  browser without Authwall: there the app itself must never set it.
- Nor can the app plant one from its script: `document.cookie` can write a
  second `authwall.sid` for a path of its own, and a sibling subdomain one for
  a parent domain, which the browser then sends first. A request carrying the
  cookie twice is decided by neither: Authwall erases every copy but its own
  and opens the page again, so the person goes on as themselves; a form
  posted, a page more than four parts deep or a WebSocket is refused, the
  copies erased all the same; `/auth/sidecar` answers 401. A copy written
  as a partitioned cookie, which Chromium keeps apart from the person's
  own, is erased by an eraser that says `Partitioned`, sent only to a
  browser that sends `Sec-CH-UA`: Firefox and Safari keep none apart and
  would read it as an eraser of the person's own. No answer carries more
  than 2 KB of erasers, under nginx's 4 KB; the rest go in the next
  answers, counted by `authwall.erase`, a cookie Authwall signs for the
  page and never forwards. A copy still sent when they are all out is
  refused, naming the way out: clear the site's cookies.
- Every answer of `/auth/sidecar` says `Cache-Control: no-store`: a
  decision holds for one request, its credential and its path. A cache
  between the gateway and Authwall that kept one would hand one user's
  `X-Auth-User` to the next request, so none is set up in the examples.
- The app's own scripts run on Authwall's origin: they cannot read that
  cookie, but they can call Authwall's pages as the signed-in user. Trust
  them as you trust Authwall; account changes ask the owner to confirm.
- The session cookie is **`HttpOnly`** (not readable from JavaScript) and
  **`SameSite`** (`lax` by default — see [`AUTHWALL_COOKIE_SAMESITE`](config.md#session-cookie)).
- It is marked **`Secure`** automatically when [`AUTHWALL_PUBLIC_URL`](config.md#authwall_public_url)
  is `https://` — keep it that way in production.
- The session secret is derived from one root secret
  ([`AUTHWALL_SECRET`](config.md#authwall_secret)) via HKDF. The CSRF token is a
  random per-session value, not derived from the root secret. Rotating the root
  secret invalidates every session, and the CSRF tokens stored in them.
- Sessions are stored in the database, so they survive restarts and are shared
  across instances that share a database. Signing out, or revoking a session
  from the profile, deletes it server-side at once: its next request is
  signed out, on every instance. A request already passed on to the app is
  not called back, and a WebSocket opened with the session closes at once on
  the instance that took the sign-out, within 30 seconds on another
  ([details](config.md#when-an-open-websocket-ends)).
- Signing out, and removing the account, also tell the browser to drop its
  copies of the site's pages (`Clear-Site-Data: "cache"`): Back shows the
  sign-in page, not the page read before. Browsers do so over `https://`
  only, and for the host that answered: a page read on another subdomain
  stays in the browser's history. An app whose pages must never come back
  sends them with `Cache-Control: no-store`.
- Authwall's own pages are sent so. A browser keeps the page it leaves,
  whole, what was typed in it too, and Back after a sign-in showed the form
  with the password in it. Back asks for the page again now, and someone
  signed in goes on from the sign-in form to where they were going.

**Why server-side sessions, not stateless cookies?** This is a deliberate choice
for an auth proxy. Server-side sessions buy *instant revocation*: revoking a
session from the profile, signing out everywhere on a password reset, and account
removal all kill live sessions immediately by deleting their rows, and the
open WebSockets opened with them ([details](config.md#when-an-open-websocket-ends)). Stateless
signed-cookie sessions can't revoke a session before it expires without
reintroducing a server-side denylist — which puts the state right back and gives
you the worst of both. For a tool whose entire job is gatekeeping, immediate
revocation is load-bearing, so sessions stay stateful. That also makes the random
per-session CSRF token below the correct design — no app-wide CSRF key needed.

## CSRF protection

Every session carries a random CSRF token. State-changing `POST` endpoints
(password change, account removal, connecting a provider, and so on)
require that token in the request body, and compare it in **constant time**.
A request without the matching token is rejected. The token is delivered to the
frontend through the `GET /auth/status` response.

A page may stand open while its session ends: a day without a use, a sign-in
or a sign-out in another tab. Its next post takes the token of the browser's
new session and goes through. A page that shows an account acts for that
account only: where another one is signed in by then, it changes nothing,
shows that one and says so, and with nobody signed in it turns to sign-in.

The links Authwall mails (a sign-in link, an address confirmation, the
approval of an email change and the new address's confirmation) open a page
that names the address and change nothing. Only the page's button acts: a
`POST` to the link's path plus `/open`, with the token and the CSRF token. A
mail filter that fetches every link in a message before it is read spends
none of them. A password reset link opens the form for a new password the
same way: its page only asks whether the link still works, and the answer
names no account.

## Rate limiting

Password sign-in is counted **per name typed**, in the database, whatever
address the tries come from: 10 passwords an hour. The eleventh is refused
without being compared, the right password too, with the answer of the
per-IP limit, "Too many requests, please try again later", until the first
of the ten is an hour old. A name is counted as typed, normalized as
sign-in reads it, whether an account holds it or not, so the answer tells
nobody which names have an account; every spelling that reaches an account
counts as one, and an account's username and address each count their own
ten. A right password gives its try back, and a new password, by a reset or
a change, takes back every try counted against the account's names. A try
counts from before its password is compared, so no more than ten are
compared at a time: one that comes while ten are still being compared waits
for them, up to 10 seconds, and goes on as soon as a right one gives its try
back; it is refused once ten have failed. The count holds across processes
and restarts, does not depend on `AUTHWALL_RATE_LIMITING`, and the hourly
pass that applies the [retention](config.md#retention) deletes the tries
over an hour old. A refused try is logged as `[password_try_refused]`, with
the account the name belongs to, if any, and the client IP.

A browser that signed in to the account before is not held. Every sign-in,
by any way in, marks the browser with the cookie `authwall.sid.mark` (the
session cookie's name and `.mark`): HttpOnly, Secure and SameSite as the
session cookie is, sent to Authwall's own pages on that host alone, kept 400
days from the last sign-in, and left by a sign-out. It holds a random token
for each account the browser signed in to, up to 10; the database keeps
only the token's hash. A marked browser's tries count with the others, but
the limit never refuses it, and its password is still checked: a copied mark
lets no wrong password in. Such a try is logged as `[password_try_spared]`.
A new password, by a reset or a change, ends the account's marks but the
one of the browser that set it; removing the account ends them all, and an
account keeps its 20 most recently used. The address's budget of sign-in
codes below spares a marked browser the same way. A stranger can spend a
name's ten and keep its password refused for up to an hour on every browser
that never signed in to the account; a sign-in link or code, where the
flows offer them, and a password reset still let the owner in.

When [`AUTHWALL_RATE_LIMITING`](config.md#authwall_rate_limiting) is enabled
(the default), the sensitive entry points are throttled **per client IP**.
An IPv6 client is its whole `/64` network, which one person holds, and an
address that comes with a port, as some proxies write it, is the address
alone:

| Endpoint                          | Limit                    |
|-----------------------------------|--------------------------|
| Sign-in                           | 10 requests / 15 minutes |
| Sign-up                           | 5 requests / hour        |
| Password reset                    | 5 requests / hour        |
| Magic-link request                | 5 requests / hour        |
| E-mail add / e-mail change request | 5 requests / hour       |
| Another verification email        | 5 requests / hour        |
| Code to confirm it is you         | 5 requests / hour        |
| Personal access token creation    | 5 requests / hour        |
| Failed bearer-token validation    | 20 requests / 15 minutes |
| Wrong magic-link or verification code | 20 codes / 15 minutes |

The bearer-token limiter covers both HTTP requests and WebSocket upgrades that
authenticate with a PAT.

Counts are held in memory, so they are not shared between processes and reset
on restart. Each limit holds at most 10,000 clients; past that, the one counted
least recently is forgotten first, so a flood of addresses takes a bounded
amount of memory and shuts nobody out. Token creation counts the tokens
created: a request answered "Confirm it is you" counts none, and the sixth of
an hour is refused before it asks. This slows credential stuffing and
brute-force attempts; it is not a substitute for an upstream WAF or
load-balancer throttling.

Wrong one-time codes are also counted **per address**, in the database, across
all of the address's codes: 10 wrong sign-in codes, or 10 wrong verification
codes, per hour. After that every code for the address is refused, the right
one too, until the wrong guesses are an hour old, except a sign-in code typed
in a browser that signed in to the account before; under
`AUTHWALL_MAGIC_LINK=code` the email has no link, and the address signs in by
mail again only then. This budget holds across
processes and restarts and does not depend on `AUTHWALL_RATE_LIMITING`. The
wrong guesses are kept as events of the address, so nothing the guessing
account does takes them back: a new code, a removed and re-added address, a
removed account or a new sign-up. A sign-up with an address another sign-up
mailed waits out the resend cooldown, as a resend does. A stranger can spend the budget and block code sign-in for an
address for up to an hour; a link in the same mail still works.

An email asked for again waits a minute, whatever `AUTHWALL_RATE_LIMITING`
says and however many ask for it at the same moment: a sign-in email, a
password reset, a confirmation email or an email change once a minute for
an address, a code to confirm it is you once a minute for an account.

## Sign-in from a new browser

Every sign-in mails the account, at an address it has confirmed. For a
browser that signed in to the account before, by its mark
([Rate limiting](#rate-limiting)), the mail is the everyday "New sign-in to
your account". A browser that carries no mark of the account, while another
one does, is new to it, and the mail asks "Was this you?": when it signed
in, from what IP address and with what browser, and a link to set a new
password. The password set by that link signs out every device and revokes
every personal access token, so a stranger who had the old one is out.

A new phone is asked about once. A private window, or a browser whose
cookies were cleared, is new each time. An account no browser signed in to
since Authwall keeps their marks has nothing to tell a new one from: its
first sign-in mails the everyday letter.

## Password storage

Passwords are hashed with **bcrypt** — never stored or logged in clear text.
The cost factor is [`AUTHWALL_BCRYPT_ROUNDS`](config.md#passwords) (default
`12`). One-time magic-link codes are bcrypt-hashed the same way. New passwords
must meet [`AUTHWALL_PASSWORD_MIN`](config.md#passwords) (default `8`), and
fit in the 72 bytes bcrypt reads: it drops the rest without a word, so a
longer new password is refused, not kept in part. That is 72 plain letters,
fewer with accented letters, other alphabets or emoji. A longer password set
before still signs in.

The bar under a new password is advice, worked out in the browser: green for
one of 12 characters of three kinds (small letters, capitals, digits, signs)
or of 16 of any, where a common word, a year, a row such as `123` and the
person's own name count as one character each. The server refuses none for
being easy to guess.

Password-reset links are stored as SHA-256 hashes, expire after ten minutes,
and are scoped to the account, not to the address they were sent to. A
completed reset settles the recovery in one transaction: the new password is
written, every reset, email-change and verification link still out for the
account is killed, with every magic link to an address of the account and
every code mailed to confirm it is the owner, every session is deleted, and
every personal access token is revoked. Changing the password from the profile
does the same, except that the session it was made from stays signed in.
Provider accounts stay connected, for the password alone
[connects none](#linking-a-provider-account).
Changing the account's email or removing it kills them too, so a link
delivered to an address the account no longer has cannot finish a recovery,
and a second change link cannot undo the first. Reset links, magic
links, and verification links are consumed by a conditional update, so two
requests carrying the same link at the same instant produce exactly one effect,
and guess counters for one-time codes are incremented in the database against
their cap.

A wrong password takes the time of one compare at the cost set now, whether
the name has an account or not: a name with none is compared with a stand-in
hash made at that cost, and a hash made before `AUTHWALL_BCRYPT_ROUNDS` was
raised, which keeps its cost until its password is set again, is compared
beside the stand-in, the answer waiting for both. A cost lowered has no such
cover: an account made before then answers a wrong password more slowly than
a name with none.

## Linking a provider account

Every account has a primary address: the first verified address it came in
with. Connecting a provider account (Google, GitHub, …) from the profile links
it at once only when the provider returns that primary address and verifies
the addresses it returns; Facebook does not, so a Facebook connect always
asks. Otherwise nothing is linked until the owner confirms it is them, with a
code mailed to the primary address: a signed-in session alone is not enough,
nor is the password. Whoever found that out could connect an account of
their own, and went on signing in with it after the owner's reset. The
password confirms where no code can come: with no mailer, or no primary
address. Someone who lost that mailbox removes the address with the password
first, where the account can do without it; the address hears of it by mail.

Five wrong answers within 15 minutes, codes and passwords together, lock this
**owner confirmation** for the account; a wrong current password at the password change
and profile forms counts among them, so a signed-in session cannot try
passwords there either. Each try is counted before its answer is compared, so
no more than five are compared however many arrive at once. An account with
no password may also confirm by signing in again with a provider account it
has linked; one with a password may not. Google, GitHub, Discord and X answer
at once where the browser is still signed in to them, so their click proves
the browser, not the person; Microsoft and Facebook are asked for a new
sign-in.

A connect starts with the profile's Connect button, a post with the
[CSRF token](#csrf-protection). A link to `/auth/<provider>?connect=1`, on
another site or in a mail, starts none: it opens the profile, which says that
nothing was connected. By that address goes on only the connect the session
already holds: one the owner has just confirmed, or answers with *Connect
anyway*.

Changing the account's email changes the primary address, so it needs the
current primary first: Authwall mails it a link to approve the move, and only
after that approval does the new address get its confirmation link. An
account without a primary confirms it is the owner before asking. A new
request ends the one before it, its approval and its link refused: a change
to a mistyped address is taken back by asking again for the right one.

An owner confirmation, by the code or the password, is asked before the other
actions that a signed-in session alone must not take: adding an address,
removing a verified one, disconnecting a provider, creating a personal
access token, setting a first password and removing the account. An owner
confirmation covers the one action that
asked for it, in the session that made it, within ten minutes; that action
spends it, and the next one asks again. An action is told its own refusals
first, an email change to an address asked for within the last minute say:
the owner is asked to confirm only once nothing else in the request refuses
it. The session keeps one waiting
action, and a proof counts for the one the page showed above it: when
another tab, or someone else holding the session, has put another action in
its place by then, nothing is confirmed and the page shows the action that
waits now. An action waits ten minutes. A mailed code confirms only in
the browser that asked for it, and only the action its mail names. An action
asked for within a minute of another gets no mail of its own: it takes a new
code once that minute is over. One given to add or change an address,
or to set a first password, covers that address or that password, and the
page names the address above the proof. An owner confirmation is spent by the
browser that gave it: a browser gets a key of its own when it signs in, and
with each proof that it is the owner, the cookie `authwall.sid.browser` (the
session cookie's name and `.browser`), which goes to Authwall's own pages on
that host alone and which no script reads. The session cookie is sent with
every request of the host, and to every host of `AUTHWALL_COOKIE_DOMAIN`; a
copy of it read where the key is not sent finds no owner confirmation: it is asked
to confirm, and cannot use the owner's. A browser signed in at one host of
the cookie's domain is asked to confirm at another, and has the key there
from then on. The key does not stop a copy of the whole browser profile,
which holds it too, nor a script in a page of the app, which runs in the
owner's browser. Removing the account takes two
different ways when the account has two: its password, the code mailed to
its primary address, and, without a password, a sign-in with a linked
provider that is on. The rule is as strong as the weaker of the two: one way
takes the other off the account, the password removes the address, and the
removal then asks for the way that is left. The address that was removed is
told by mail. An unverified
address is removed without asking: it is no way in, and removing it is how a
typo is fixed.

A user held at the verify step puts a mistyped address right there: the
page names the address, and **Change it** under it takes the right one. The
right address takes the wrong one's place in one step, and every link and
code still out for the account ends: the mistyped mailbox is a stranger's,
and its letter could otherwise confirm it on the account. An address that
is refused, for the access rules or an account that has it, changes
nothing. The owner confirmation is shut to a held user, so a sign-in of the last
ten minutes stands for it, for a first address too; after that, they sign
in again first, with the **Sign in again** button the page shows under that
answer.

A provider is not disconnected and an address is not removed when nothing
that remains could sign the owner in under the flows that are on. A provider
that is off, a username while the password flow is off, and a confirmed
address with neither magic links nor the password flow on are no way in.

## Access control

Registration is **open by default** — anyone who can reach the sign-in page can
create an account. To run Authwall as a gate for a known set of users,
configure the [access rules](config.md#access-rules): `AUTHWALL_ALLOWED_EMAILS`,
`AUTHWALL_ALLOWED_DOMAINS`, and the matching deny lists. When any allow list is
set, the default flips to deny. The rules are enforced on every sign-in flow,
including OAuth (checked against the provider's verified emails: a denied one
refuses the sign-in, and one outside the allow lists is left out of the
account), and against every verified address the account already holds.

They hold what is already signed in too. The rules are read at startup; once
Authwall restarts with a rule that refuses an account, its browser sessions are
sent to the sign-in page, which says why, its personal access tokens get
403, its WebSockets are refused, and its account pages allow only signing
out. Nothing is deleted:
when the rule is removed and Authwall restarts, the same sessions and tokens
work again. An account that keeps no address of its own, signed in with a
provider, is judged by the addresses that provider gave at its last sign-in,
confirmed or not, as that sign-in was.

The rules also bind username accounts: registration by username is disabled
while any rule is configured, and an account with only a username has no way to
meet them, so its sign-ins, sessions and tokens are refused alike. How that is
decided, and how a refusal is reported, is under
[access rules](config.md#access-rules).

[`AUTHWALL_CONFIRM_EMAIL_REQUIRED`](config.md#email-confirmation) holds users
at an email-confirmation step until they prove control of their address before
any request reaches the app. With an allow list and the email flow it cannot be
turned off, nor can `AUTHWALL_CONFIRM_EMAIL`: Authwall refuses to start, since
a typed address would otherwise pass the list as is.

A confirmation link proves who reads the mailbox, not who signed up. Opened in
the browser that signed up, or another one signed in to the account, it just
confirms the address. Opened anywhere else, it hands an account whose only way
in is its password to whoever reads the mailbox: every session and personal
access token of the account ends, the password stops working, and the browser
that opened the link sets a new one. A stranger who signed up with someone
else's address is shut out the moment its owner clicks. An account with
another way in, a linked provider or a confirmed address, is not handed over,
nor is one that had its username before the address was added, whose owner may
have mistyped it: the link asks to sign in to that account first, and stays
valid; beside it, *Not my account* takes the address off that account and lets
the reader sign up with it. An address confirmed since the link was mailed,
with the code of a newer mail say, is a way in itself: the older link hands
nothing over and asks to sign in first.

An address still pending on one account never locks its owner out of another.
A proof that someone reads the mailbox takes it from an account that has
another way in: a magic link, or a provider that vouches for the address.
Once nobody confirmed a pending address within the confirmation window, with
no link still open, a proof takes it from any account. Where a confirmed
email is required, it then yields without a proof too, to whoever signs up
with it, adds it or moves to it. Where it is not required
(`AUTHWALL_CONFIRM_EMAIL_REQUIRED=no`, or no confirmation is sent), nobody is
asked to confirm and the window says nothing: the address stays with the
account that signed up with it, a sign-up with it reads "Email already
exists", an add or an email change "Email already registered", and only a
proof moves it.

A confirmed email can become required later: by
`AUTHWALL_CONFIRM_EMAIL_REQUIRED`, or by a mailer set up where there was
none. An account that was let in before that is in use, and stays: it is
held at the email confirmation from its next request, its owner asks for the mail
there and confirms, and a sign-up, an add or an email change with its address
reads as above, "Email already exists" or "Email already registered". Only an
account that never got past the email confirmation goes with its address.

So a sign-up, an added address and an email change tell whether an account
holds the address they name: where a new address goes through, a held one
reads "Email already exists" or "Email already registered". Each try spends
one of the five an hour that the sign-up, or the add and the change, allow
an IP address ([rate limiting](#rate-limiting)). An address the access rules
refuse is refused before it is looked up, and tells nothing. A sign-up with
a username an account holds reads "Username already exists", its address
confirmed or not.

The address leaves the first account in the step that gives it to the next
one: a sign-up that is refused, an add told to sign in again and a requested
change take nothing. An account the move leaves with no username, no provider
and no address is removed in that step, its sessions, tokens and picture with
it. A confirmed address never moves; each release is in the auth log, and so
is each account removed, with its uid and the reason `no_identity_left`.
A claim that fails on the way takes nothing either: the step is all or
nothing, and the picture of an account it removed goes once it is done.

A sign-in asks before it removes an account: the account may be the person's
own, signed up where nobody had to confirm the address. The page of a magic
link, the page of its code, and the sign-in page after a provider say that an
account already uses the address and never confirmed it. Its owner signs in
with the password and keeps it; *Start a new account* removes it and starts a
clean one. The choice is shown only past the proof, so it tells nothing to
someone who does not read the mailbox.
A provider connected from the profile and the link of an email change are
proofs of the mailbox too, and ask the same: *Connect anyway* and *Change
anyway* remove that account, and nothing else does.

## Open-redirect protection

Sign-in and similar flows accept a `return` parameter so the user lands back
where they started, whichever way they sign in: the password form, sign-up, a
magic link or code (the mailed link carries the `return`), or a provider
(Authwall keeps it in the session while the user is away). Authwall only honours
a `return` value that is either a relative path, or an absolute URL on the same
host as — or a subdomain of — `AUTHWALL_PUBLIC_URL`'s hostname, or, with
`AUTHWALL_COOKIE_DOMAIN` set, on a host under that domain, which the session
cookie reaches already. A mailed link and a provider come back through the
public URL: a path asked on another host under the cookie domain is taken on
that host, the one the request names, so the user lands on the app the
sign-in began on; a host outside it keeps the path, on the public URL's host.
Protocol-relative URLs (`//evil.com`), backslash tricks, encoded leading slashes
and control characters (a browser drops a tab or a line break, so
`/<tab>/evil.com` would be `//evil.com` to it) are rejected, and a relative path
is resolved once on the public origin and must stay on it, so `return` cannot be
used to bounce users to an attacker's site; a value it refuses is never mailed
or kept, and a kept one is checked again when it is used. Every subdomain of
that hostname, and every host under the cookie domain, is a landing, so one
taken over by someone else is one too: keep them your own. The sign-in page's
`Content-Security-Policy` lets its form through to them, and nowhere else.

A request that fails is sent back only to a page of Authwall's own: a post
of the sign-in page or the profile goes back to that page, by the path the
request names, so `POST //evil.test/auth/sign-in` is no way to another
site. Any request outside `/auth`, a script's or a page of the app's, is
answered `500` with its id where it was made, with no session made or
changed for it.

A link to a page of Authwall's own says nothing its sender chose. A page
that tells of something done, such as "Email updated" or "We've sent a
password reset link", is drawn only in the tab where it was done: opened by
its address it is the form that does it, the profile or sign-in. `?email=`
fills the field of a form, with an address alone, and no sentence of the page
shows it.

## Audit log

Authentication events — sign-in, sign-out, sign-up, password changes, password
resets, email changes, provider connect/disconnect, session revocation — are
recorded in the database with their outcome (success / failure / no-op). A
sign-in's record says whether the browser was new to the account,
`is_new_browser` in its `custom`. The
`bin/activity-summary` [CLI tool](cli.md#operations-and-reporting) summarises
them over a time window.

## Error reporting

When [Sentry](config.md#sentry) is enabled, Authwall sends it every error its
one error handler meets, a refusal too, and scrubs events before they are
sent: `sendDefaultPii` is off, the request body is removed, and so is every
request header but `User-Agent`, `Content-Type`, `Content-Length`, `Referer`,
`Origin` and `Host`. The value of every query parameter but `return` and
`error` is replaced with `[Filtered]` wherever a URL can appear: the request
URL, the `Referer` header, transaction events, and the HTTP breadcrumbs the
SDK records for incoming and outgoing calls. The app behind names its own
parameters, and Authwall cannot know which of them holds a secret; the names
stay readable. A `return` that is itself a URL, such as the sign-in page's
naming a confirmation link, is redacted the same way. The request log applies
the same redaction to its request line and to `Referer`. A secret written
into a path, `/reset/<token>`, is not hidden.

The error of a failing database query names the query, with placeholders,
and the database's reason. No value of it is in Sentry, in the log or in
what a start that it stopped prints: where MySQL quotes the address a
unique index refused, the error says `[Filtered]`.

Sentry is told, and nobody else: no request Authwall sends carries the
SDK's `Sentry-Trace` or `Baggage`, which name Authwall's version, its
Sentry environment and the public key of its DSN. The app behind, a
sign-in provider and the mail service receive neither.

Which requests are traced is Authwall's choice alone, at
`AUTHWALL_SENTRY_TRACES_SAMPLE_RATE`. The `Sentry-Trace` and `Baggage`
of a request name its trace and nothing more: a flag, a rate or a
number in them that says "trace this one" or "leave this one out" is
not read.

## Response headers

Authwall sets these on its own pages and endpoints (everything under `/auth`);
proxied upstream responses are untouched and keep whatever the app sends.

- `Content-Security-Policy` — confines the sign-in SPA to its own origin
  (`default-src 'self'`), lets its forms land on subdomains of the public
  host as well (`form-action`), allows avatar images over HTTPS and `data:`
  previews, and blocks framing with `frame-ancestors 'none'`. On the page,
  `script-src` and `style-src` name a nonce made for that view, which the
  page's own scripts and styles carry, and nothing else: markup that got into
  the page would run nothing. Every other answer under `/auth` keeps `'self'`
  and `'unsafe-inline'` there.
- `X-Frame-Options: DENY` — clickjacking protection for browsers predating
  `frame-ancestors`.
- `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`.
- `Cache-Control: no-store` on each page, and on the answers of
  `/auth/status` and `/auth/sidecar`: no browser or cache on the way keeps
  one.

## Running behind a proxy

Authwall reads the client IP from the `X-Forwarded-For` header according to
[`AUTHWALL_TRUST_PROXY`](config.md#authwall_trust_proxy) (default: trust one
proxy). The same setting governs HTTP requests and WebSocket upgrades. That
trust assumption is load-bearing for several user-visible signals:

- Per-IP **rate-limit keys** (sign-in, sign-up, PAT creation, bearer-token
  validation, etc.).
- **Last-used IP** shown for browser sessions and for personal access
  tokens; opening a WebSocket is a use, as opening a page is.
- **Source IP** recorded on every row in the `auth_events` audit log, kept
  for a year by default ([retention](config.md#retention)).

Deploy Authwall **behind a reverse proxy or load balancer that overwrites
`X-Forwarded-For`** with the real client connection (nginx's `real_ip_header`,
Caddy's `trusted_proxies`, an LB that strips inbound and appends its own, etc.),
and set `AUTHWALL_TRUST_PROXY` to `hops/N` for the N proxies in front, or to
their addresses. A directly reachable instance should set
`AUTHWALL_TRUST_PROXY=none` so no client can send
`X-Forwarded-For: 1.2.3.4` and have that value become the recorded IP. The
default trusts exactly one hop, so an extra proxy left unaccounted for makes the
"last used from 8.8.8.8" line only as trustworthy as who can reach that hop.

## Hardening checklist

- [ ] The upstream app is reachable only through Authwall, never directly.
- [ ] Authwall runs behind a TLS terminator; `AUTHWALL_PUBLIC_URL` is `https://`.
- [ ] The upstream proxy or load balancer **overwrites `X-Forwarded-For`** from
      the real client (see [Running behind a proxy](#running-behind-a-proxy)).
      Otherwise rate-limit keys, last-used IPs, and audit IPs are spoofable.
- [ ] Clients reach Authwall's port only through that proxy; an instance
      they reach directly sets `AUTHWALL_TRUST_PROXY=none`.
- [ ] `AUTHWALL_SECRET` is managed deliberately, or `data/secret.key` is
      persisted.
- [ ] The container's root file system is read-only (`--read-only`, or
      `read_only: true` in a Compose file), with `/app/data` mounted
      writable. The image's program is root's, and its user writes that
      folder alone.
- [ ] Rate limiting is left enabled (or handled by an upstream proxy).
- [ ] Registration is restricted with the access rules if sign-up is not meant
      to be open.
- [ ] `AUTHWALL_BCRYPT_ROUNDS` is set appropriately for your hardware.
- [ ] Sentry (if used) is on a trusted DSN; redaction is automatic.
