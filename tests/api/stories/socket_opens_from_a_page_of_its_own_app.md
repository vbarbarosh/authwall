# A socket opens from a page of its own app

Olga runs one Authwall for her apps under `mydomain.test`, as the recipe
"Several apps, one sign-in" sets it up: `AUTHWALL_PUBLIC_URL` is
`apps.mydomain.test`, and `AUTHWALL_COOKIE_DOMAIN=mydomain.test` gives
one sign-in to `notes.mydomain.test` too, with WebSockets on. Ann,
signed in, opens the notes page, and it opens its socket, of
`notes.mydomain.test`. A page of the wiki asks for the notes socket, and
Mallory's page asks with Ann's cookie from her own site.

## Expected

Ann's notes page opens its socket, on any port, as does a page of the
public URL and of the domain itself; a proxy in front that Authwall
trusts may name the host. The wiki page is refused the notes socket, as
are Mallory's page, a page on another port or scheme, a look-alike
host, a host or an origin with a user in it, an origin written as no
browser writes it, and a sandboxed page. Without a cookie domain the
notes page is refused, as before.

## Why

A socket was taken only from a page of the public URL, so the apps
beside it, which the session cookie reaches, had none: their pages were
refused `origin_mismatch`. A page asking for a socket of its own host
is the app's own page. A page of one app asking for another's is not,
and an open socket reads all the other app sends, with no CORS answer
between them, so it stays refused.
