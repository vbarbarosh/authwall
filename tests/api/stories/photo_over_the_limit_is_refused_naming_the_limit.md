# Photo over the limit is refused, naming the limit

Ann signs in and opens her profile. She types her name and picks a
photo she took with her phone, 6 MB, over the 5 MB a profile photo may
be, and presses Save changes.

## Before

Run on `3135650`, in a browser and with a Sentry set to a collector on
the same machine: the page answered "An error occurred [req_…]".
Nothing was saved, neither the photo nor the name. The log held the
upload library's `MulterError: File too large` with its stack, and
Sentry received it as an exception. A file that is no image, sent the
same way, was answered "Invalid image" and reached no Sentry.

## Expected

The page answers "This photo is too large: up to 5 MB", where it says
"Invalid image" for a photo it cannot read. Nothing of that save is
kept, and the upload leaves no file behind. It is a refusal, as
"Invalid image" is: Sentry receives nothing, and the log keeps the one
line every told refusal writes. A photo under the limit then saves,
with her name. A file sent in another field, which the page never
does, is answered "This upload could not be read", a refusal too.

## Why

Ann can act on words that say what is wrong and what fits: she picks a
smaller photo. "An error occurred" tells her nothing, and counted in
Sentry as a failure, her photo hides the failures that are real.
