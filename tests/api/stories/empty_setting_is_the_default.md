# Empty setting is the default

Ann copies `.env.example`, fills in her Amazon SES key, secret and
sender, and leaves `AUTHWALL_SES_REGION=` as it came, blank under the
comment "Optional, defaults to us-east-1". Bea signs up, and her
confirmation mail goes to `email..amazonaws.com`, a host nobody has.
Ben's env file has `AUTHWALL_CONFIRM_EMAIL=` with nothing after it.
The start warns "must be one of auto, off, ...; got """ and goes on
with the confirmation off, as if he had written `off`.
A blank `AUTHWALL_MAGIC_LINK=` turns the magic link off the same way.

## Expected

Each blank line reads as no line at all: the region is us-east-1, the
confirmation and the magic link are chosen automatically, on with a
mailer, and nothing is warned. Every variable left empty gives the
settings it gives unset.

## Why

"An empty value means use the default" (docs/config.md) is kept by
each setting's reader (src/helpers/strict/is_unset.js). Three text
settings with a default had none: the empty text was taken as the
value. `AUTHWALL_PUBLIC_PATHS` stays apart: an empty list is a list,
no public path.
