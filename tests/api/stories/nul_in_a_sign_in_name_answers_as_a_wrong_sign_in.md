# NUL in a sign-in name answers as a wrong sign-in

Mallory tries names on Ann's sign-in form with a script, a NUL among the
characters of one of them. Ann later reads her account's sign-in history.
On her profile she also names a new token for her laptop, the name pasted
with a stray control character.

## Expected

On every engine: the sign-in answers "Invalid username or password", and
the failed attempt is recorded, the name without its control characters.
A token label is kept without them. A wrong password answers and is
recorded as before.

## Why

A crafted request could make the answer a 500, and a Sentry error, and
keep the attempt out of the history the account's owner reads. Every text
field of an event, and a token's label, drops control characters
(0x00-0x1f and 0x7f) before it is stored, as a display name does.
Every other form refuses such a name or address in words.
