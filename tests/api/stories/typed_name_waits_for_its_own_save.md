# A name typed on the profile waits for its own save

Ann types a new name on her profile. Before she presses Save changes she
sees that her password is old, and changes it in the form below.

## Expected

"Password updated.", and the name she typed is still in its field; the name
over it, in the card, is the one saved. Save changes saves the new one. The
same with any other form of the page (the photo removed, an address or a
provider taken off) and with a look at her sessions and back.

A photo she chose and has not saved yet stays in sight the same way, and is
the one Save changes sends. Once saved, neither waits any more: the next save
sends no photo, and the field holds the name as it was stored, its spaces
gone. What she typed, or chose, while a save was on its way waits for the
next one.

The page loaded again, or shown to another account signed in since, holds
what is stored and nothing else.

## Why

Every success on the page draws it anew. That wrote the stored name over the
typed one, without a word, and the stored photo over the chosen one, which
the next save then sent, unseen. A photo saved was sent again with every
later save, and Firefox puts a file chosen back when the page is loaded
again, with no sign of it.
