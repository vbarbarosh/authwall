# Broken seed never prints itself

The operator gives `AUTHWALL_SEED` as JSON and misses a comma:

```
[{"username":"admin","password":"Winter-PASSWORD-1" "emails":["admin@example.com"]}]
```

Authwall runs under `restart: unless-stopped`, its log collected.

## Expected

The start still fails, with `AUTHWALL_SEED: not valid JSON`; a JSON seed that
is not an array of objects fails with `AUTHWALL_SEED: a JSON seed is an array
of objects`. Neither stdout nor stderr holds any part of the seed.
`AUTHWALL_SEED_FILE` already answered a broken file this way.

## Why

A parser's own message, and the source line Node prints with an uncaught
error, quote what they failed on. The seed's text is passwords, so only the
place of an error is told.
