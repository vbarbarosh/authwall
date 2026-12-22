# Profile photo that does not load shows the initials

Fay signed up with Facebook, and her profile shows the photo Facebook
gave. Months later its address no longer answers.

## Expected

The round avatar shows her initials, `FS`, as for an account with no
photo. "Remove photo" stays, since the account still has the address; a
click takes it away. A photo she chooses while the old address is still
loading stays in sight when that one fails.

A file she chooses that is no picture shows her initials too, until she
saves: Save answers "Invalid image", and the stored photo is back.

## Why

The profile drew the photo and nothing more: one that did not load, the
stored one or a file just chosen, was a broken image in the circle.
Authwall keeps the address a provider gives at the first sign-in, and
such an address may expire. An uploaded photo stops loading too when its
file is lost, as with a container started again without its `data`
folder. The page now draws the initials when the photo does not load.
Nothing is stored: a photo that loads again is shown again.
