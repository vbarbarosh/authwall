# iPad with iOS 12 opens the sign-in page

Ann opens the app on an old iPad.
It stays at iOS 12, the last release for it,
and every browser on it is Safari 12 inside.
Authwall sends her to its sign-in page.

## Expected

The page opens, laid out as on a new iPad,
and she signs in; so do her profile, her sessions and the other views.

## Why

Every page of Authwall is one file, `spa.html`, with one script.
A word of newer JavaScript, such as `?.` or `??`,
stops the whole script, not its line:
the page stayed at its logo, with no word of why.
Under the logo's cover the spaces were gone too:
Safari before 14.1 sets a `gap` in a grid alone, not in a flex row,
so icons, fields and buttons touched.

The page is written for Safari 12 now:
its script is ES2019, its gaps stand in grids,
and a call Safari 12 lacks stands behind a check.

`.browserslistrc` names the oldest browsers the page opens in,
Safari 12 among them.
No browser of the browser suite is as old,
so the test reads the page as text,
looks each tag, style and call of it up in MDN's table
of what each browser knows since when,
and names each line with something one of them does not know.
Such a line is written another way:
`a && a.b` for `a?.b`, a margin for a gap in a flex row,
`word-wrap` for `overflow-wrap`, which Safari up to 15.6 knows
and still keeps on the first of several like elements alone:
a long address ran out of the card where its code is asked for.
What is newer and does no harm, `:focus-visible` for one,
stands in the test's own list with the reason.
The letters of an avatar, where `Intl.Segmenter` is missing:
`tests/playwright/profile-initials-keep-a-letter-whole.spec.js`.
