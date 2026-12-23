# Strength bar is green for a strong password alone

Bea signs up and types `password123`, then ten letters `a`, then her own name
and the year she was born. Cid lets his browser make a password for him. Dora
does not see red from green.

## Expected

Under an empty field the bar is empty. It is red for Bea, a third of it, with
the words "Easy to guess" at its end, and "Too short" before the password has
the least length. A longer one of one kind of character, `mountain lake`, is
orange: "Could be stronger". It is green, whole, with the word "Strong", for a
password both long and mixed: 12 characters of three kinds (small letters,
capitals, digits, signs), as Cid's is, or 16 of any kind, as a sentence of
four words. The word is there for Dora, and a screen reader tells it as it
changes.

The same after a reset link, and on the profile, whose form had no bar.

## Why

The bar counted characters: ten of any were green, and green says that all is
well. Now a piece a guesser tries first counts as one character: a common
word, in capitals or with `@` for `a` too, a row of the keyboard, a year, a
part said twice, a name of the person or of the site. What is left has to be
long.

The bar is advice, worked out in the page and sent nowhere: Authwall takes any
password of the least length, as before.

The page's part is tried by
`tests/playwright/strength-bar-is-green-for-a-strong-password-alone.spec.js`.
