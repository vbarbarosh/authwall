# Sidecar sign-in comes back to the page asked

Nina's team serves its app through nginx or Caddy, with Authwall beside it
as the sidecar that decides. Signed out, Nina opens a file,
`/files/Tom&Jerry.pdf`, a tag, `/tags/c++`, a note, `/notes/a%23b`, and a
search, `/search?q=books&page=2`.

## Expected

The gateway sends Nina to sign in, and after it she is on the page she
asked, its query too. `/auth/sidecar` names the address in its 401's
`X-Auth-Redirect`, the page asked encoded as its `return`, and both recipes
redirect to it. A 403, her address not confirmed yet with
`AUTHWALL_CONFIRM_EMAIL_REQUIRED`, names the verify page the same way. When
the gateway's path headers disagree, or name nothing, it is sign-in with no
`return`.

## Why

The recipes built the address themselves, from the path alone, not encoded
for a query. Nina landed on `/files/Tom`, on `/tags/c` and two spaces, on
`/notes/a`, and on `/search`, another page than the one asked. Neither nginx
nor Caddy can encode a value for a query; Authwall reads the page asked from
the gateway's headers, and builds the address as its proxy mode does.
