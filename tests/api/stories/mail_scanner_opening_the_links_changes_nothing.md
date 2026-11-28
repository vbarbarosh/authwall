# Mail scanner opening the links changes nothing

Ann's mailbox sits behind a link-scanning filter (Safe Links, Proofpoint,
Mimecast, a webmail preview). Before she sees a mail, the filter fetches
every link in it: one GET, no cookies, nothing pressed. Authwall mails four
links: the sign-in link, the confirmation link of a new account, the
approval of a move to a new address, and the new address's confirmation.

## Expected

A link opens a page that names the address and changes nothing; only its
button acts, with a POST that carries the token and the CSRF token. The
scanner's GET leaves every row as it was and signs nobody in. The owner
presses the button, and the link works as before.

## Why

A scanner reads no advice. "If it was not you, do not open the link" in a
mail protects nobody whose filter opens it first.
