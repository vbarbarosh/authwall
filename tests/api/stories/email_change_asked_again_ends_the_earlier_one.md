# Email change asked again ends the earlier one

Nina moves her account from `nina@authwall.test` to a new address and
mistypes it: `nina@exmaple.test`. She approves the change from her old
address, sees the slip, and asks again for `nina@example.test`. The link of the first
change is in the mailbox of the mistyped address, which someone else may
read: typo domains are often registered.

## Expected

The new request ends the earlier change: its link, and its approval if
still waiting, are refused. The change Nina asked last goes through.

## Why

A change had no way to be taken back, and a new request left the earlier
one live for its 30 minutes. Whoever read the mistyped mailbox could open
its link, and the account moved to their address; a password reset to it
then handed them the account. Nina heard of it only from the notice at her
old address, afterwards. The earlier rows are marked used, not deleted:
they hold the wait before an address is asked again.
