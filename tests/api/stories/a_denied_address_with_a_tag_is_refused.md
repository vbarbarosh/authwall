# A denied address with a +tag is refused

Authwall admits `corp.test`, and the operator denies `bad@corp.test`:
Bob, who left. Like most mail hosts, `corp.test` delivers `bad+1@corp.test`
and `bad+anything@corp.test` to Bob's mailbox. GitHub sign-in is on.

## Before

Run on `699f0f9`: Bob signed up as `bad+1@corp.test` and was signed in,
the confirmation mailed to his mailbox. A magic code went to
`bad+x@corp.test`. GitHub, giving `bad+gh@corp.test`, signed him in. An
account he made as `bad+1@corp.test` before the rule signed in with its
password, and its session from before the rule kept reaching the app.
Only Gmail's tags were seen through, by `normalize_email`.

## Expected

Every way in with a `+tag` of the denied address is refused as the
address itself is: sign-up, a magic link, GitHub and a password sign-in
answer "Email is not allowed", nothing is mailed, and a session from
before the rule is sent to sign in. `other+1@corp.test`, not denied,
signs up as before. An allow list stays exact: with `foo@corp.test`
allowed, `foo+1@corp.test` is refused, as before.

## Why

A denied address names a person, and their `+tag` is the same mailbox:
the deny check compares the address and the address with its local part
cut at the first `+`. It is one check, `authorize_email`, which every way
in and the check of the addresses an account holds go through. The
stored address keeps its tag, and allow lists are not widened: a tag
admits no one an allow list does not name.
