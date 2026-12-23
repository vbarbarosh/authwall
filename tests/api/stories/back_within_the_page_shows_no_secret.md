# Back within the page shows no secret

Ann makes an access token for her backup script, copies it, goes on to her
profile and gets a coffee. Bea signs up with an address to confirm, and
goes to read her mail. Both leave their computers unlocked, and Mallory
presses the browser's Back button at each.

## Expected

The tokens page tells no token: it is told once, as the page says. The
sign-up form is there with the name and the address Bea typed, for her to
correct, and with both password fields empty. The same for a password typed
on the profile and not sent.

Ann signs out, or removes her account. The page holds nothing of hers, and
Back goes to the page before, which asks who is signed in and turns to
sign-in (`account_page_after_sign_out_turns_to_sign_in.md`).

## Why

Authwall's pages are one page, its views side by side and one of them shown.
A view left was only hidden, with all that was typed and told in it, and
Back showed it as it was. `view_secrets_clear` of `spa.html` empties it as it
is left. The token mattered most: it works on after its owner signs out, and
no list says that somebody read it.

After a sign-out every view kept what it had drawn of the account: its name,
its addresses, its devices. The page is loaded anew, and in its own place in
the history, for a browser keeps a page it leaves, whole, for some minutes
and shows it again on Back.
