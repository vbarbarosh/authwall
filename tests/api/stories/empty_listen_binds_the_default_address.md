# Empty LISTEN binds the default address

Ann runs Authwall from source on a server, behind nginx on the same
machine. Her env file, copied from a template, has the line `LISTEN=`
with nothing after it: to her it means the default, 127.0.0.1, as docs
say an empty value does. Mallory, on the network, tries the server's
port 3000 directly. Bea runs the Docker image with an env file that has
the same blank line, on a network with IPv6: her proxy reaches the
container by its IPv6 address.

## Expected

From source, an empty LISTEN binds 127.0.0.1, as an unset one does. In
the image it binds the image's `::`, as an unset one does there: Bea's
container answers by its IPv6 address and by its IPv4 one, and on its
published port as before. A LISTEN that names an address binds that
address, in the image too. On a machine whose kernel has IPv6 off, `::`
binds 0.0.0.0, and the image starts there as before.

## Why

Every variable reads an empty value as "use the default"
(src/helpers/strict/is_unset.js), LISTEN too: taken as an address, an
empty one makes Node open every interface. The default is the one of
where Authwall runs: 127.0.0.1 from source, `::` in the image, whose
start line fills a blank LISTEN with it. The image bound 0.0.0.0, IPv4
alone, and refused every connection to its IPv6 address: on an IPv6
network nobody reached the sign-in page. `bin/self-check` starts the
image, asks `[::1]` inside it for `/auth/health`, and asks the published
port of one started with a blank LISTEN.
