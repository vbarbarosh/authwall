# Two removals at once keep a way in

Xena signs in with GitHub or with X; neither gives an address, and she has
no password. She is signed in on her laptop and on her phone. On the
laptop she confirms it is her and disconnects X; on the phone, at the same
moment, she confirms and disconnects GitHub.

Gil signs in with GitHub or with a sign-in link to his confirmed address,
and has no password. On the laptop he removes the address while, on the
phone, he disconnects GitHub, both confirmed and sent at the same moment.

## Expected

One of the two goes through and the other is refused, as it is when it
comes second: "Cannot disconnect GitHub: it is your only sign-in method",
or "Cannot remove email: it is your only sign-in method". Each account
keeps one way in.

## Why

Each removal counted what remains, then, after the confirmation, deleted,
with nothing held between. On PostgreSQL and MySQL two requests run at
once: each saw the other's way still there, both deleted, and Xena and Gil
had no way left in. Each now judges again, with the account's row locked,
in the transaction that deletes.
