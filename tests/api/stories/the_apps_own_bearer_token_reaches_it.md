# The app's own bearer token reaches it

The app behind Authwall has an API with bearer tokens of its own: a
public endpoint under `/lib/`, and Ann's page calling `/api/things` with
the app's token beside her session cookie, over HTTP and a WebSocket.
The operator turns on personal access tokens, Authwall's `awp_…` ones.

## Before

Run on `b1c5b63`: every `Authorization: Bearer` was read as Authwall's.
The app's token was answered `401 Invalid personal access token` on the
public path, on Ann's signed-in request and on `/auth/status`; without a
session, a private path answered 401 where no token gets the sign-in
redirect. Each one counted as a miss: the 21st request from one address
was answered 429. A WebSocket with Ann's session and the app's token was
refused, with tokens off as well, and one with the app's `Basic`
credentials was refused as malformed.

## Expected

Only a token of Authwall's form, `awp_…`, is Authwall's. Any other
`Authorization` is the app's: it reaches the app untouched, counts as no
miss, and the request is decided by its path and its session as if it
carried none, on HTTP, `/auth/status`, `/auth/sidecar` and a WebSocket.
An unknown `awp_` token is still refused 401, and a valid one still
signs the request in and stays with Authwall.

## Why

`awp_` is the prefix Authwall gives every token it makes, so the form
alone tells Authwall's tokens from the app's. A token of another form
can never be one of Authwall's: refusing it broke the app, and counting
it blocked the app's own clients.

The nginx and Caddy sidecar examples drop only Authwall's token too
(`the_sidecars_pass_the_apps_own_authorization.md`).
