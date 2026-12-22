# Sign-in from a new browser asks "Was this you?"

Ann signs in on her laptop every morning, and each morning she is mailed
"New sign-in to your account". Sid has her password. One night he signs in
to her account from his own browser.

## Expected

Sid's sign-in mails Ann a letter of its own, "Was this you? A new browser
signed in to your account": when, from what address and with what browser,
and the link that sets a new password. It comes in place of the everyday
letter, not beside it. She sets the new password, and Sid's browser is
signed out and the token he made is refused.

Her laptop's sign-ins keep the everyday letter, a sign-out or not. Her new
phone is asked about once, by whatever way in it comes, and is known from
then on. A browser that signed in to another account alone is new to hers.

An account no browser signed in to since Authwall keeps their marks has
nothing to tell a new one from: that first sign-in has the everyday letter.
An account with no confirmed address is mailed nothing, as before.

The sign-in's event says which it was: `is_new_browser`.

## Why

Every sign-in mailed the same letter, so a stranger's was one more among
the owner's own, and read by nobody. The browsers that signed in to an
account are known by their marks
([browser_that_signed_in_before_keeps_signing_in.md](browser_that_signed_in_before_keeps_signing_in.md)):
one with no mark of the account is not one of the owner's, or is new.
