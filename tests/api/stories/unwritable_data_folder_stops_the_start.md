# Unwritable data folder stops the start

Ann copies the first recipe of docs/recipes.md on a Linux server and
runs it without making `./data/authwall` first. Docker makes the folder
for the mount as root, and the image runs as user 1000. Later a folder
of it, or `secret.key`, is left by another user, from a run as root.

## Before

Run on `cdb2055`: with the data folder Authwall cannot write, the start
stopped on a bare "EACCES: permission denied, mkdir
'/app/data/logs'", naming no fix. With only `uploads/` unwritable, it
started and `/auth/health` answered 200, a photo left to fail later.
With a `secret.key` it cannot read, it stopped on "EACCES: permission
denied, open '/app/data/secret.key'".

## Expected

The start stops with a non-zero exit, before it listens, on a line that
names what refused, the user and the fix: "The data folder /app/data
cannot be written by user 1000, which Authwall runs as: chown -R
1000:1000 the data folder /app/data, or the host folder mounted there
(docs/getting-started.md, Where data lives)". The same for `logs/`,
`uploads/` and `temp-uploads/` ("The folder /app/data/uploads …"), for
`secret.key` ("… cannot be read …"), and a read-only mount is told to be
mounted writable. A data folder it can write starts as before.

## Why

Every Docker recipe mounts a host folder at `/app/data`, and the first
start is where an operator meets the owner it was given; a bare EACCES
sends them searching. The fix is on the host, so the line says the
`chown` to run there, and the recipes now run it before the first start.
A folder found unwritable only by the write that needs it fails a person
instead of the start.
