# Sign-in link goes to the address the account holds

Ann's account holds `mocha@authwall.test`, the address she confirmed.
On her phone she types it as `MOCHA@AUTHWALL.TEST` and asks for a sign-in
link. Her mail host, like some do (RFC 5321 lets it), tells `MOCHA@` and
`mocha@` apart.

## Expected

The link goes to `mocha@authwall.test`, whatever spelling was typed,
with sign-up open or closed. An address no account holds, a sign-up by
link, goes out as typed, without the spaces around it.

## Why

A sign-in link proves the mailbox it reaches (AW-82): the account's
address is matched without regard to case, so the link must go where the
account proved it can read, not to another mailbox a host may keep under
another spelling.
