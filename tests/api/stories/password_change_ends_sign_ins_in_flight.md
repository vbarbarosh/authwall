# Password change ends sign-ins in flight

Ann's password leaked. Mallory signs in with it again and again, from
60 browsers, 2 ms apart. Ann changes her password on her profile, or
resets it by mail, to shut Mallory out: the change ends every session of
the account but her own, in the transaction that writes the new password
(AW-110).

## Expected

None of Mallory's sessions is signed in after the change or the reset,
on SQLite, MySQL 5.7 and 8 and PostgreSQL 17. A sign-in caught in the
middle is told "The password changed meanwhile: sign in again"; Ann stays
signed in after her own change. Sessions signed in before the change are
all ended, as before.

## Why

A sign-in reads the account's password once, before a bcrypt compare that
takes a quarter second, and saves its session after it. Once saved, it
reads the password again with the account's row locked, so a change in
progress commits first; a password other than the one it read ends the
new session. A later save of that session only updates its row, never
writes it anew, and a sign-in that fails midway leaves no session signed
in.
