# One name in two Unicode spellings is one account

José signs up by his username. An `é` is one character, as keyboards send
it, or an `e` and an accent after it, as a name copied from some systems has
it: the two look the same, and Unicode calls them the same text. Later he
signs in with his name pasted from such a text. Zoë does the same with her
address, `zoë@corp.test`. Mallory signs up as José, in the other spelling.

## Expected

José is in with his password, and Zoë with hers, by a link, by a code and by
a reset, whichever spelling they type; what is mailed goes to Zoë's address
as she gave it. Mallory reads "Username already exists".

Wrong passwords for both spellings count together. The access rules know an
address and a domain in both, and so do the seed and the operator's
commands.

A name is stored in its composed spelling, the `é` in one character
(Unicode's NFC), as mail asks for an address (RFC 6532). The first start of
this version composes the names stored before. Two accounts that hold one
name in two spellings by then both stay: each signs in with the spelling it
was made with, and a line of the log names the two,
`[unicode_spelling_kept] ⚠️ user_uid=… username="José" user_uid_same_name=…`.
Taken back, the migration leaves each name in the spelling its owner typed.

## Why

With the right password José read "Invalid username or password", and
Mallory held an account whose name looks like his. A denied address signed
in once its accent was typed apart.

Two accounts with one name do not stop the start: whoever signs up twice
before an upgrade could keep the app closed after it, and no command renames
an account.

A password is taken as it is typed: the hash of one set in the other
spelling cannot be made again without it, and its owner would be shut out.
