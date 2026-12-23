# App's own bearer token reaches the app

The app behind Authwall has an API with bearer tokens of its own: a
public endpoint under `/lib/`, and Ann's page calling `/api/things` with
the app's token beside her session cookie, over HTTP and a WebSocket.
The operator turns on personal access tokens, Authwall's `awp_…` ones.

## Expected

Only a token of Authwall's form, `awp_…`, is Authwall's. Any other
`Authorization` is the app's: it reaches the app untouched, counts as no
miss, and the request is decided by its path and its session as if it
carried none, on HTTP, `/auth/status`, `/auth/sidecar` and a WebSocket.
An unknown `awp_` token is still refused 401 where a sign-in is needed,
and a valid one still signs the request in and stays with Authwall. On a
public path neither is looked up, and both stay with Authwall
(`public_page_opens_signed_in_while_the_database_is_away.md`).

## Why

`awp_` is the prefix Authwall gives every token it makes, so the form
alone tells Authwall's tokens from the app's. A token of another form
can never be one of Authwall's: refusing it broke the app, and counting
it blocked the app's own clients.

The nginx and Caddy sidecar examples drop only Authwall's token too
(`sidecars_pass_the_apps_own_authorization.md`).
