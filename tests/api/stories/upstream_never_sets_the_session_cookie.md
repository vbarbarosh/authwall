# The app behind Authwall never sets its session cookie

Ann is signed in to Authwall, and through it to the apps behind it. One
of them answers a page with `Set-Cookie: authwall.sid=…`: an app on a
domain of its own behind a proxy-mode Authwall, or one whose page lets a
visitor inject a header. Mallory signed in herself and put her own
session cookie into that answer.

## Before

Run on `b1c5b63`: the cookie went through to Ann's browser as the app
wrote it, over plain HTTP in proxy and in direct mode, on a WebSocket's
101 and on an app's answer refusing a WebSocket. Ann's next
`/auth/status` named Mallory's account: what Ann typed from then on went
into it. A broken value in its place signed Ann out. A cookie of that
name for another `Path`, with spaces around the name, or with an empty
name (`=authwall.sid=…`, which the browser sends back as
`authwall.sid=…`) went through the same way.

## Expected

Authwall drops from the app's answer every `Set-Cookie` that the browser
would send back as `authwall.sid`, whatever its `Path` or `Domain`: on
HTTP, on a WebSocket's 101 and on a refusal of a WebSocket. Ann stays
signed in as herself. The app's other cookies reach her browser
untouched. The log says `upstream_session_cookie_dropped` with the
answer's status, its path and how many went, never a cookie's value.

## Why

The app and Authwall share one origin, so a cookie the app sets is
Authwall's to read. AW-19 kept the cookie out of the requests the app
receives; this keeps it out of the answers the app sends.

Behind the nginx and Caddy sidecar examples, the app's answer goes to
the browser without Authwall, and neither can drop one `Set-Cookie`
among others: there the app must never set that cookie. A script of the
app still runs on Authwall's origin, as `docs/security.md` says.
