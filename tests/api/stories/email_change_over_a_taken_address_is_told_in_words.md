# Email change over a taken address is told in words

Ann moves her account from `old@authwall.test` to `new@authwall.test`:
she asks, approves from her old address, and gets the confirm link at
the new one. Before she opens it, Bob's account takes `new@`: Bob
signed up with it, or a provider vouched for it, or he confirmed it.

## Expected

Over a confirmed address Ann is told "An account already uses this
address", nothing changes, and her link stays usable. An unconfirmed
claim yields to Ann's link as it yields to every other proof of the
mailbox (AW-25): when Bob's account has another way in, the address
leaves it and the move completes. When his claim is past its 15-minute
confirmation window and his account has no other way in, the move would
remove the account, so Ann is asked first, as every proof of a mailbox
asks: "Change anyway" completes the move. A fresh claim of an account
with no other way in stays for its 15 minutes: Ann is asked to try again
later.

## Why

The confirm link proves Ann reads the mailbox (AW-82); an unproven claim
on it must not end in a server error, and a confirmed address stays with
its owner. Bob's fresh claim keeps its minutes for the reason it does
under every other proof: its account's only address would go, and leave
it with no way in.
