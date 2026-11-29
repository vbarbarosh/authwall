# Theme file never answers for a route

Ann runs Authwall behind nginx, whose `auth_request` asks
`/auth/sidecar` about every request to her app. She mounts a theme
folder someone else made: beside its `spa.html` it holds a
`sidecar.html`, a `status.html` or a `profile.html`.

## Expected

`/auth/sidecar` still refuses a request with no credential, in any case
of its letters and with a trailing slash; `/auth/status` answers its own
JSON; `/auth/profile` sends nobody signed in to sign in. A file of the
theme named as no address of Authwall's is served as before:
`/auth/hello` answers `hello.html`.

## Why

The page folder is served before the session, so a logo or a stylesheet
costs no session row, and so ahead of Authwall's own routes: a file
named as one of them would answer in its place, and a `sidecar.html`
would let every request through nginx. The folder steps aside for every
address Authwall answers itself, read from its routes once they are all
in place.
