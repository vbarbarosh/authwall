# Secret key appears whole or not at all

Ann starts Authwall for the first time, with no `AUTHWALL_SECRET`, on a
disk with almost no room left. Authwall makes its root secret and writes it
to `data/secret.key`, and the disk fills in the middle of the key: the test
gives the start room for 20 bytes of it, or for 40. The start stops. Ann
makes room and starts Authwall again.

Elsewhere Ben's orchestrator starts two copies of Authwall at once on one
new data folder.

## Expected

The start that ran out of room leaves no key behind, and no file of its
own. The next start makes a whole key and runs on it. Two starts at once
end with one key, and both of them use it.

## Why

The key was written in place, so the start that ran out of room left the
bytes it had written as the key (AW-211). With 20 of them every start after
it stopped: "data/secret.key must be at least 32 characters". With 40 the
next start ran on a key 3 characters shorter than the one it makes, with no
word. The key is now written whole to a file of its own in `data/`, and
linked into place: a link never replaces a key already there, so the
second of two starts at once reads the first one's, as before. The file of
its own is removed after the link, or after a write that failed. A data
folder that makes no hard links, on vfat, exFAT or some SMB shares, refuses
the link, and the key is written in place there, as before.
