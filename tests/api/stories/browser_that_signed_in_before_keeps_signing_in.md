# Browser that signed in before keeps signing in

Mallory guesses Ann's password from a thousand addresses, ten wrong ones
an hour, and Ann's password is refused for the hour, her right one too
([password_guesses_at_one_name_stop_at_ten_an_hour.md](password_guesses_at_one_name_stop_at_ten_an_hour.md)).
Or he asks sign-in codes for her address and spends its ten wrong codes
([wrong_codes_have_a_budget.md](wrong_codes_have_a_budget.md)). Ann is at
the laptop she always signs in on, signed out last night.

## Expected

Ann's laptop signs in with her password, or with a code, all through
Mallory's flood: it signed in to her account before, and keeps its mark,
a sign-out notwithstanding. Its mistypes are compared and count with
Mallory's tries. Her new phone is refused until the hour passes, or
signs in with a mailed link, and is marked from then on. One browser
keeps the marks of several accounts, each sparing its own names alone.

A mark copied into Mallory's browser lets no wrong password in: the
password is still checked. Mallory's own account's mark spares nothing
of Ann's. A reset from Ann's phone ends her laptop's mark, the phone's
stays; a change on the laptop ends the phone's. Removing the account
ends them all, and a mark no sign-in renewed for 400 days spares
nothing. A mark cookie a sibling host plants beside the laptop's, full
of other tokens, hides nothing.

The mark is the cookie `authwall.sid.mark`: a random token per account,
HttpOnly, sent to `/auth` alone, kept 400 days. The database keeps its
hash. A spared try is logged:
`[password_try_spared] user_uid=… mark_uid=… ip=…`.

## Why

A limit per name is one a stranger can spend: his guesses held Ann's own
browsers out as long as he kept guessing (AW-07), and ten wrong codes he
asked for himself held her code sign-in for an hour (AW-36). A browser
that already signed in to the account is Ann's; the guesses of others
need not hold it.
