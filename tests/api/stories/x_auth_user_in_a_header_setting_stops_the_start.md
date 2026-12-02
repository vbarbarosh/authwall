# X-Auth-User in a header setting stops the start

Ann's app reads who is signed in from `X-Auth-User`. Testing it, she sets
`AUTHWALL_SET_HEADERS='X-Auth-User=admin'` and forgets it there; later she
copies the docs' example, `AUTHWALL_UNSET_HEADERS='X-Auth-User;X-Forwarded-User'`.
Bea, a visitor, opens a public page; Ann signs in.

## Expected

Either setting stops the start, naming its entry by its number: "AUTHWALL_SET_HEADERS
entry 1 names X-Auth-User, the header Authwall sets alone to tell the app
who is signed in (docs/security.md)". So does the underscore spelling,
`X_Auth_User`, which PHP and Apache read as `X-Auth-User`. Other headers
load as before, as the docs' example now does:
`AUTHWALL_UNSET_HEADERS='X-Forwarded-User;Remote-User'`.

## Why

Both were taken, and the start went on. The set one told the app that
every visitor was `admin`, Bea on a public page too; the unset one told it
that nobody was signed in, Ann too. The docs' own example was the second.
