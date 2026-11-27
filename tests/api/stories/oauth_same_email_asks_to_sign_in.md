# Provider sign-in asks to sign in to the account of its address

Ann signs up with `ann@authwall.test` and a password.
Weeks later, on the sign-in page, she presses Continue with Google;
Google vouches for the same address.

## Before

Run on `cc6fb9d`: Ann was signed in to a second account, made just then,
holding only the Google identity; her address stayed with her own.
Asking the new account to verify an email answered
"No unverified email found". Signed in with her password,
Ann could not connect Google either:
"Google account already linked to another user".

## Expected

No account is made. Ann is back on the sign-in page, not signed in,
and told: "An account already uses this address. Sign in to it,
then connect Google from your profile."
She signs in with her password, confirms it is her and connects Google.
From then on, Continue with Google signs her in to her one account.

GitHub, Microsoft, X and Discord do the same, each named in the message.
Facebook vouches for no address, so its sign-in is never told:
it makes an account of its own, as before
(`facebook_address_is_kept_unconfirmed.md`).

## Why

An address the provider vouches for proves the mailbox,
not that the Google account is Ann's: linking by address alone
would let into her account whoever holds that Google account
(`matching_email_never_links_a_provider.md`). A second account helps no one:
Ann holds two halves, the new one can never take her address,
and hers can never take Google.
The message is given only for an address the provider vouches for,
so it tells nothing to someone who does not read that mailbox.
