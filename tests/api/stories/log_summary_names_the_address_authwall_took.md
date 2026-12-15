# Log summary names the address Authwall took

Ben runs Authwall behind one reverse proxy, as the default
`AUTHWALL_TRUST_PROXY=hops/1` says. Mallory tries passwords and writes
`X-Forwarded-For: 203.0.113.66`, Ann's office address, then
`192.0.2.1`; her proxy adds the address it saw, `198.51.100.7`. Another
client sends `X-Real-IP` alone. In the morning Ben runs
`bin/log-summary` to see who it was.

## Expected

Each request is counted under the address Authwall took as the client,
the one its limits and the sign-in history took: Mallory's both under
`198.51.100.7`, one row; the `X-Real-IP` client under the address it
came from. With `AUTHWALL_TRUST_PROXY=none` a request counts under the
address it came from whatever it forwards; with `hops/2` under the
address the first of the two proxies saw. A line of a log written
before the client was named counts under the address it came from.

## Why

The summary took the first address of `X-Forwarded-For`, then
`X-Real-IP`, the words a client writes itself: Mallory's requests were
filed under Ann's office and under an address of her choosing, and Ben
went looking for the wrong one.
