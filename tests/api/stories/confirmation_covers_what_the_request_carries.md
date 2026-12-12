# A confirmation covers what the request carries

Ann adds an address to her account. Her page asks her to confirm it is her,
and she does. Before she presses Add again, someone who holds a copy of her
session cookie sends a request to add another address, one that someone
reads.

## Expected

The other address is not added. The confirmation Ann gave was for her
address, and the request from the copy is asked to confirm, as any new one.
Ann's address is then added, once.

- Her page names what waits, "Adding ann@authwall.test needs the owner", so
  an address another request put in its place reads differently.
- An address is compared as the mailbox it is: hers typed again in other
  letters is still hers.
- A first password works the same way: Ann confirms hers, and another one
  sent first from the copy is not set. Neither the status answer nor the
  session holds anything of the password: the server compares a digest keyed
  with its own secret.

## Why

A confirmation covered the kind of action: any address, any first password.
Whoever held a copy of the session waited for the owner to confirm her own
request, then sent one of the same kind first with its own content: its
address, the way back into the account from then on, or its password
(AW-139).
