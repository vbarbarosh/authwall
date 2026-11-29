# Empty LISTEN binds the default address

Ann runs Authwall from source on a server, behind nginx on the same
machine. Her env file, copied from a template, has the line `LISTEN=`
with nothing after it: to her it means the default, 127.0.0.1, as docs
say an empty value does. Mallory, on the network, tries the server's
port 3000 directly. Bea runs the Docker image with an env file that has
the same blank line.

## Expected

From source, an empty LISTEN binds 127.0.0.1, as an unset one does. In
the image it binds the image's 0.0.0.0, as an unset one does there, and
Bea's container answers on its published port as before. A LISTEN that
names an address binds that address, in the image too.

## Why

Every variable reads an empty value as "use the default"
(src/helpers/strict/is_unset.js), LISTEN too: taken as an address, an
empty one makes Node open every interface. The default is the one of
where Authwall runs: 127.0.0.1 from source, 0.0.0.0 in the image, whose
start line fills a blank LISTEN with it. `bin/self-check` starts the
image with a blank LISTEN and asks its published port for
`/auth/health`.
