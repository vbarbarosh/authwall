# Proxy mode keeps the Host whatever Connection names

Ann runs her wiki and her notes behind one Authwall in proxy mode.
A reverse proxy behind it tells the two apart by `Host`,
which Authwall passes on as the client sent it.
Mallory asks for `notes.myapp.test` and names `Host` in `Connection`.
Authwall takes that header off with the others `Connection` names,
and Node writes one of its own: the reverse proxy's address.
The reverse proxy answers with whatever it serves under that name,
a site Ann never put on a domain.

## Expected

In proxy mode the reverse proxy gets the `Host` the client asked for,
named in `Connection` or in `Proxy-Connection` or not at all,
and `X-Forwarded-Host` says the same.
In direct mode the app gets its own host, as before.

## Why

Authwall keeps back the headers the caller's `Connection` names
(RFC 9110, 7.6.1): they belong to the caller's own connection.
`Host` does not: it says which site the request is for,
and a request never leaves without one.
Now a name in `Connection` never takes it off.
