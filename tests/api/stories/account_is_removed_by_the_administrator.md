# Account is removed by the administrator

Bob left the company. Olga, who runs Authwall there, took him out of the
seed, and he still signs in: the seed makes accounts and removes none.
Only Bob could delete his account, on his profile page.

## Expected

Olga runs `bin/account-remove bob`. It names the account, as
`bin/password-set` does, removes nothing, says how to run it to remove
that account, and exits 1. The command it prints names the account by its
uid: a username may hold what a shell would run, and an address may
belong to another account by then.

She runs it with `--yes`. Bob is signed out everywhere, his tokens are
refused, and his password signs nobody in. His photo is gone. His sign-in
history stays, tied to no account, and says who removed it: the
administrator. Everybody else's account is as it was. No mail goes out.

While the seed still names him, the command says so before and after: the
next start would make the account again.

A name no account has, or one that fits two accounts, removes nothing.
Bob can sign up again where sign-up is open.

## Why

An account taken out of the seed kept its password and its sessions, and
the administrator had no way to end it but the database itself.
