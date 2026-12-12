# A seed read another way than it was written stops the start

Olga seeds two users in the compact form,
`ops:pass-1:ops@myapp.test;admin:Winter:PASSWORD-1:admin@myapp.test`. The
admin's password has a `:` in it. In another seed she separates two
addresses with `;` where the form wants `,`. Her seed file carries a
hash made by another program, `$2y$…`.

## Expected

- The start stops with "AUTHWALL_SEED: entry 2 has more than three
  fields; a password with ":" or ";" in it goes in the JSON form". No
  user is created, and the output holds no part of the seed.
- The entry left by the `;` has no `:`: the start stops with
  "AUTHWALL_SEED: entry 2 has no ":"; an entry is
  username:password:emails, and "," separates its addresses".
- An entry of two fields, `alice:change-me-1`, and one of three read as
  they did.
- A seed file hash of the version `$2y$`, or of a cost under 04 or over
  31, stops the start: "user 1: "password_hash" is not a bcrypt hash
  Authwall can check"; `$2a$` and `$2b$` are taken.

## Why

The compact form was split at every `:` and the second field taken as
the password: the admin was created with the password `Winter`, six
characters where Olga wrote seventeen, and the address was lost. The
second address after a `;` became a user of its own with no password
(AW-128). The seed file took any `$2a$`, `$2b$` or `$2y$` hash of any
two-digit cost, while the sign-in's check answers false to `$2y$` and to
the costs 00, 03, 32 and 99: the account was created and no password
signed in to it (AW-111).
