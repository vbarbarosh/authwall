# Provider account is connected by the administrator

Ann's company signs in to Authwall with Google alone. Her Google account
is deleted by mistake and made again: the same address, a new id.
Bob, at another company, signed in with a password for a year; then Olga,
who runs Authwall there, added Google, and the passwords went off.

## Expected

Each presses Continue with Google and is told: "An account already uses
this address: ask your administrator to connect this Google account to
it".

Olga runs `bin/provider-connect google ann@authwall.test`. It names the
account, and the sign-in that was refused: when, from where, with which
browser. It connects nothing and exits 1. Olga checks with Ann that both
are hers, and runs it again with `--yes`. Ann presses Continue with
Google and is in the account she had: the app behind Authwall gets the
same `X-Auth-User`. Bob too.

The same at Microsoft, once Authwall moved to another app registration:
Microsoft gives each app an id of its own for the same person. GitHub, X
and Discord do as Google does, each named in the message.

A person who can sign in to the account another way that is on is told to
do that, and to connect the provider from the profile, as before
(`oauth_same_email_asks_to_sign_in.md`).

At an address no account has, or one nobody was refused at, the command
says so and connects nothing.

## Why

The page said "sign in to it, then connect Google from your profile".
Nothing that was on signed in to it, so both were out for good.

Authwall connects no account by its address alone: Ann's may be a new
colleague's by now, and he would get her account
(`matching_email_never_links_a_provider.md`). The administrator knows who
asks.
