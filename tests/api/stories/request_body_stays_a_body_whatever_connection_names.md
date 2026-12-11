# Request body stays a body whatever Connection names

Ann's app sits behind Authwall and trusts `X-Auth-User`,
which only Authwall sets.
Mallory, not signed in, sends a `GET` to a public page with a body,
and the body is itself a request:
`GET /private/admin` with `X-Auth-User: admin`.
In `Connection` she names `Content-Length`.
Authwall takes that header off with the others `Connection` names
and sends the body on.
The app gets a `GET` that says it has no body,
and reads what follows as a request of its own:
Mallory's, as `admin`, past every rule of Authwall.

## Expected

The app gets one request, and Mallory's body is its body:
a `GET`, a `DELETE`, an `OPTIONS` or a `POST`,
with `Content-Length` or chunked,
the header named in `Connection` or in `Proxy-Connection`.
Any other header named there still stays with Authwall.

## Why

Authwall keeps back the headers the caller's `Connection` names
(RFC 9110, 7.6.1): they belong to the caller's own connection.
`Content-Length` and `Transfer-Encoding` do not:
they frame the body, and Node has read the body by them.
A `POST` was framed again as it left.
A `GET`, a `DELETE` and an `OPTIONS` left saying they had no body,
the body right behind them.
Now a name in `Connection` never takes those two off.
