# The sidecars pass the app's own Authorization

An app runs behind the nginx or the Caddy sidecar example, or the nginx
recipe, and has bearer tokens of its own: a script calls it with
`Authorization: Bearer app-token-123`, a page with `Basic` credentials.
Ann's script uses her Authwall token, `Bearer awp_…`, beside them.

## Before

Run on `37985d8`, the examples in real nginx and Caddy containers in
front of a stand-in for Authwall and an app that echoes what it gets:
Authwall's check saw every `Authorization`, and the app got none of
them. nginx set the header to nothing, Caddy removed it: an app behind a
sidecar never got its own token, while behind Authwall itself it now
does (`the_apps_own_bearer_token_reaches_it.md`).

## Expected

Authwall's check still sees every `Authorization`, its own token
included. The app gets every one but Authwall's: a bearer token of its
form, `awp_…`, the scheme in any case, is dropped once checked; the
app's own bearer token, `AWP_…` and `Basic` reach it untouched. Checked
the same way, in nginx and Caddy, with the example files as they are,
only the ports and hostnames changed for the box.

## Why

The rule is Authwall's own (`personal_access_token_from_authorization`):
nginx drops by a `map` of the same pattern, Caddy by a matcher and
`request_header`, which Caddy runs after `forward_auth`, so the check
sees the token first. nginx and Caddy cannot run in this suite, so its
test reads their configs and holds their pattern to Authwall's rule,
case by case.
