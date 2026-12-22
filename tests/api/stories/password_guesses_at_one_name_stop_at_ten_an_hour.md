# Password guesses at one name stop at ten an hour

Mallory guesses Ann's password, `ann@corp.test`, from a thousand
addresses, each well under its own limit of 10 sign-ins every 15
minutes. He also tries names nobody holds, to learn which ones have an
account. Ann mistypes her password now and then.

## Expected

A name gets 10 passwords an hour, from any address. The eleventh is
refused without being compared, with "Too many requests, please try
again later", the words of the limit per address: Ann's right password
too, until the first of the ten is an hour old. A name is counted as it
is typed, normalized as sign-in reads it, so every spelling that reaches
an account counts as one; an address and a username of one account each
count their own ten. A name no account holds is answered the same, after
the same tries. Forty guesses sent at once compare no more than ten.
Twenty of Ann's browsers sending her password at once all sign in: a
try that comes while ten are being compared waits for them, and goes on
as soon as a right one gives its try back.

The log names the account the refused name belongs to, if any, and the
address it came from: `[password_try_refused] user_uid=… ip=…`.

A right password, once the access rules let it in, gives its try back:
Ann's mistypes count, her sign-ins never do. A sign-in link or code
still lets her in while her password is refused, and a new password, by
a reset or a change, takes back the tries counted against every name of
her account. The hourly pass that applies the retention deletes every
try over an hour old, so the table holds no more than the last two
hours'.

## Why

The limit per address held each address alone. Nothing counted the
guesses at one account together, so from 1,000 addresses Mallory could
try 40,000 passwords an hour on Ann's (AW-07). The count is kept in the
database, so it holds across processes and restarts, and with
`AUTHWALL_RATE_LIMITING=0`.

Mallory can spend Ann's ten and keep her password refused for an hour
on every browser that never signed in to her account; one that did is
not held
([browser_that_signed_in_before_keeps_signing_in.md](browser_that_signed_in_before_keeps_signing_in.md)).
A sign-in link, a code, or a password reset still let her in.
