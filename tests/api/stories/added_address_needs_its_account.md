# Added address is confirmed only where its account is signed in

Sam already has an account: username `sam`, a password, and his GitHub
linked. It has no email yet, so his profile offers "Add email". He adds
`vera@corp.test`, Vera's address, and Authwall mails Vera "confirm this
address". Vera taps the link on her phone.

## Expected

Vera's tap confirms nothing. Her browser is not signed in to Sam's account,
so it is sent to sign in ("Sign in to confirm this address"), with the link
kept as where to return. She cannot sign in to Sam's account, so the address
stays unconfirmed, and Sam's sessions are untouched.

Sam confirms his own added address in a browser signed in to the account:
the one that added it, or his phone after signing in there. A tap elsewhere
does not use the link up.

Sam keeps an account with nothing linked, a username and a password alone,
the same way. Vera is asked to sign in, and *Not my account* takes her
address off it.

An account signed up with the address is handed over to whoever taps, with a
username beside it or not.

## Why

A confirmation link proves who reads the mailbox (AW-25). Handing the
account to that reader works when the password is the only other way in:
the handover voids it. Sam's GitHub would survive it, and he would sign
back in with Vera's address confirmed on his account. So an account with
another way in waits for the link in a browser signed in to it.

An account that had its username before the address was in use without it.
Its owner may have mistyped an address of their own: handed over, the
account, and the app behind it, went to a stranger for one wrong letter
(AW-180). A sign-up has nobody but the reader of its mailbox to vouch for it.
