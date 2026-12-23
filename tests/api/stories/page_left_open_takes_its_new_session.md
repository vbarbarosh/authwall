# A page left open takes its new session

Ann's browser shows the sign-in page in the evening, and she signs in there
the next morning. Or the browser opens her tabs of yesterday at once, and
two of them show the sign-in page.

At home Ann and Bob share a computer. Ann's profile is open in one tab; Bob
signs in in another.

## Expected

The first press goes through, in every form of the pages: a sign-in, a
sign-up, a password reset, a magic link. The same on Ann's profile once she
has signed out and in again in another tab.

Ann saves her name on her profile after Bob signed in. Nothing changes in
either account. The page shows Bob's account from then on, the passwords and
the photo she had put in the fields gone, and says: "Nothing was changed:
another account is signed in here now, the one this page shows".

With nobody signed in any more, her save turns the page to sign-in: "You are
signed out: sign in to go on". Signed in, she is back on her profile.

## Why

A form carries the token of the session its page was drawn in, so another
site cannot post it. A visitor's session ends a day after its last use, and
a sign-in or a sign-out starts a new one. The page kept the old token: each
form read "Invalid CSRF Token", and the sign-in page asked for the password
again. After a sign-in from two tabs the same words stood on the profile,
where nothing had failed.

The refusal made the page read the new token, so a second press went
through, for whoever was signed in by then. Ann's name went to Bob's
account under her own profile, which said "Profile saved.".

A press on a sign-in, a reset or a mailed link acts for the name on it,
whoever is signed in. A press on a profile acts for the account it shows,
and is not sent for another.
