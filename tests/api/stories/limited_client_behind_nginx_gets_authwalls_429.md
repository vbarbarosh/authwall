# Limited client behind nginx gets Authwall's 429

Ann's nightly script calls her app behind the nginx sidecar example, or
the nginx recipe of `docs/recipes.md`, with her Authwall token,
`Authorization: Bearer awp_…`. Ann revokes the token and forgets the
script, which keeps trying. After 20 wrong tokens from its address in 15
minutes, `/auth/sidecar` answers `429` with `Retry-After`.

## Expected

From the 21st try the script gets `429 Too Many Requests` with the
`Retry-After` Authwall gave, as behind Caddy, and can wait that long.
A header Authwall cannot read gets Authwall's `400`, headers over its
16 KB its `431`. A failure of Authwall, stopped or failing inside its
check, is still nginx's `500`, and the app's own `500` reaches the
client as the app wrote it. Sign-in for `401`, email verification for
`403` and a signed-in request go as before. Checked in real nginx with
the example and the recipe, only the ports and hostnames changed for the
box.

## Why

nginx's `auth_request` lets a `2xx` through, hands `401` and `403` to
their `error_page`, and turns any other answer of the check into its own
`500` before `error_page` sees it, so an `error_page 429` never fires.
`auth_request_set` takes its values first: the location keeps the
check's status and `Retry-After`, sends the `500` to a named location,
and that location answers with Authwall's status, or `500` for any
other. Caddy's `forward_auth` passes such an answer as it is. nginx
cannot run in this suite, so its test puts each answer of the check
through every `auth_request` location of the configs as nginx decides
it.
