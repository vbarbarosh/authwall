# A password too long for bcrypt is refused where it is set

Ann uses a password manager that makes passwords of 80 letters, and Nina
types a passphrase of 30 Ukrainian words' worth of letters. Each signs
up, resets a forgotten password, changes it on the change-password page
or on the profile. The operator makes a seed user's hash with
`bin/password-hash`, or puts the password in `AUTHWALL_SEED`.

## Expected

A new password longer than bcrypt reads, 72 bytes, is refused wherever it
is set: "Password must be at most 72 characters, fewer with accented
letters, other alphabets or emoji". Nothing changes: no account, the
reset link unspent, the old password kept. A password of 72 bytes, 72
plain letters or 24 euro signs, is set. `bin/password-hash` refuses one
and makes no hash, and a seed entry with one stops the start, naming the
entry and never the password. A password of more than 72 bytes set
before still signs in.

## Why

bcrypt reads the first 72 bytes of a password and drops the rest, without
a word. An 80-letter password was kept as its first 72 letters, so any
password that began with them signed in, whatever came after; a letter
outside plain English takes two to four bytes, so a password of 30 such
letters lost its end too. The person believed in a password stronger
than the one kept. Hashing the password first would read it whole, and
change every stored hash's format; so a password is kept within what
bcrypt reads instead.
