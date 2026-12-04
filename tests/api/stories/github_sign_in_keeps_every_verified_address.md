# GitHub sign-in keeps every verified address

Ann signs up with GitHub, which lists two addresses, both verified:
ann@home.test, her primary, and ann@work.test. At work she asks for a
sign-in link to ann@work.test.

## Expected

The link opens the account GitHub made: it holds both addresses,
confirmed, and ann@home.test, GitHub's primary, is its primary, in
whatever order GitHub lists them. A connect does the same: Ann, signed
up by ann@work.test and not yet confirmed, connects her GitHub, and
ann@work.test is confirmed. An address GitHub lists unverified is left
out, and one another account holds stays with it, as before.

## Why

docs/oauth-providers.md says Authwall keeps every verified address
GitHub reports. Only the first was kept: the link to the second made a
new, empty account, and a connect left Ann's own copy of it unconfirmed,
though GitHub proved the mailbox. Under access rules each verified
address is checked already, so no address passes that was refused.
