# Mapped IPv4 in hex counts as its own client

Ann's Authwall sits behind a proxy that writes each IPv4 client into
`X-Forwarded-For` as an IPv4-mapped IPv6 address in hex, as Node's URL
writes it: 198.51.100.66 is `::ffff:c633:6442`. Mallory, at that
address, guesses passwords, at a name after another: ten at one name
would stop it from any address, Ann's own too
([password_guesses_at_one_name_stop_at_ten_an_hour](password_guesses_at_one_name_stop_at_ten_an_hour.md)).

## Expected

Mallory's eleventh guess is answered "Too many requests, please try
again later", and so is one written `0:0:0:0:0:ffff:198.51.100.66`, the
same address. Ann, at `::ffff:c633:6401`, keeps her own count and signs
in, and her sessions page shows her address as `198.51.100.1`.

## Why

Only `::ffff:198.51.100.66` was taken as its IPv4. Any other spelling
fell to the IPv6 rule, one client per `/64`, and every IPv4 client so
written shared one key, `0:0:0:0::/64`: Mallory's guesses stopped
everyone behind that proxy. The sessions page showed `c633:6401`.
