# Profile initials keep a letter whole

Anna has no photo, and her profile shows her initials in the round
avatar. She saves her name as `Анна 🙂`.

## Expected

The avatar shows `А🙂`: the first letter of each of the first two words,
each whole, as she sees it. A flag (`🇲🇩 Ion`, `🇲🇩I`), a family emoji or
an accented letter typed as two characters (`émile zola`, `ÉZ`) stays
whole the same way. A glyph wider than the circle is cut at its edge.

## Why

The initials took the first UTF-16 unit of each word, and an emoji or a
flag is two units or more: the avatar showed `А` and half of the smile,
a broken character. A letter typed with its accent apart lost the accent
(`EZ`). They are now taken by what a person sees as one letter
(`Intl.Segmenter`). Safari before 14.1 has no such call: there an
emoji is still whole, a flag is its first half.
