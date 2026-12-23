# Linked account goes by its address

Ann has two Google accounts, her own and the one of her work. From her profile
she connects the work one, `ann.work@gmail.com`. She connects GitHub too, which
lists two addresses of hers, and X, which gives none.

## Expected

Her profile's Google row reads `ann.work@gmail.com` and her GitHub row her
primary address there. X's row keeps the number X knows her by: nothing else
names that account. `GET /auth/status` sends the address as `provider_email`
beside each linked account's `value`, and null where the provider gave none or
the row is no provider's.

It is the address the provider gave at the last sign-in: Ann renames her work
account at Google, signs in with it, and the row reads the new one. An account
linked on 1.17.3 or earlier, which kept no address, shows its number until she
signs in with it once.

## Why

The row read `109876543210987654321`, the number Google keeps for the account
and never shows her. She could not tell which of her Google accounts is
connected, nor which one Disconnect would remove.

An identity keeps its provider's addresses normalized, for the access rules:
Google's as `annwork@gmail.com`. The profile shows an address as it was entered,
so the row takes the spelling of the account's own address where that is the
same mailbox. Once Ann removes the address from her account, the row reads
`annwork@gmail.com`.
