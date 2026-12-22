# Denied address with a +tag is refused

Authwall admits `corp.test`, and the operator denies `bad@corp.test`:
Bob, who left. Like most mail hosts, `corp.test` delivers `bad+1@corp.test`
and `bad+anything@corp.test` to Bob's mailbox. GitHub sign-in is on.

Or the operator denies the address Bob signed up with, as it is written
in the sign-in history: `bad+work@corp.test`.

## Expected

Every way in with a `+tag` of the denied address is refused as the
address itself is: sign-up, a magic link, GitHub and a password sign-in
answer "Email is not allowed", nothing is mailed, and a session from
before the rule is sent to sign in. With `bad+work@corp.test` denied,
`bad@corp.test` and `bad+home@corp.test` are refused the same.

`other+1@corp.test`, not denied, signs up as before. So does
`+15557654321@corp.test` where `+15551234567@corp.test` is denied: a `+`
an address begins with is no tag. An allow list stays exact: with
`foo@corp.test` allowed, `foo+1@corp.test` is refused, as before.

## Why

A denied address names a person, and their `+tag` is the same mailbox:
the deny check compares the address and the denied one, both without
their tags, each local part cut at the first `+` past its first
character. It is one check, `authorize_email`, which every way in and the
check of the addresses an account holds go through. The stored address
keeps its tag, and allow lists are not widened: a tag admits no one an
allow list does not name.
