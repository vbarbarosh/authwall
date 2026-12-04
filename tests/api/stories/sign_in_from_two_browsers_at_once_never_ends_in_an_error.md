# Sign-in from two browsers at once never ends in an error

Ann signs in with Google for the first time on her laptop and on her
phone, and both come back from Google at the same moment. Another day she
connects her Google from her profile on both at once, or her work Google
on the laptop and her home Google on the phone. Ann and Bob connect one
Google at the same moment, Ann to her account and Bob to Bob's. Nina asks
for a sign-in link on her laptop and on her phone, for an address with no
account yet, and opens both at once.

## Expected

Each second browser is answered as when it comes second. Ann's and Nina's
sign in to the one account the first one made. Ann's second connect opens
her profile, Google connected. Whichever of Ann and Bob comes second reads
"Google account already linked to another user", and Ann, with two
Googles, "A Google account is already connected; disconnect it first".

## Why

Each looked for the account or the link, found none, and wrote one. The
unique index on `user_identities` stopped the second write, on MySQL two
first sign-ins deadlocked, and the second browser read "An error
occurred". The one stopped now reads what the other wrote and answers from
it; a sign-in link is proved once more.
