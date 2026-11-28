# IPv6 network guesses are stopped at the limit

Mallory guesses Ann's password from one IPv6 home line: her `/64` holds
more addresses than she could ever use, and she takes a new one for every
guess. Behind a proxy that writes the client's port into
`X-Forwarded-For` ("198.51.100.9:1000"), every new connection looks new
the same way.

## Before

Run on `bb27d3e`, Authwall behind one proxy with its limits on: eleven
wrong sign-ins from `2001:db8:1:2::1` to `::b` were each answered
"Invalid username or password", and so were eleven from
`198.51.100.9:1001` to `:1011`. The sign-in limit, 10 per 15 minutes per
client, counted each address apart and never stopped her.

## Expected

The eleventh guess from the same `/64`, or from the same address with
another port, is answered "Too many requests, please try again later".
Another network, `2001:db8:1:3::1`, or another IPv4 address, still has
its own count. Every limit counts the same way: sign-in, sign-up, resets,
links, tokens, and the wrong-code and wrong-token counters.

## Why

One person on IPv6 holds a whole `/64`, so its addresses are one client;
a port is no part of a client. Counting each address apart left the
limits for whoever had IPv6 (AW-07). A `/56` would also merge 256
networks, which can belong to several customers, so the network counted
is the `/64`.
