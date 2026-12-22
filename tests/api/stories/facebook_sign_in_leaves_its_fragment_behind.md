# Facebook sign-in leaves its fragment behind

Fay opens the team's notes at `/notes`, is sent to sign in and chooses
Facebook. Facebook sends her back to Authwall with `#_=_` after the
callback's address, as it does with everyone.

## Expected

She lands on `/notes#`: the page she asked for, with an empty fragment of its
own in the place of Facebook's. The first sign-in, which makes her account,
and every later one land the same, and so does a sign-in that asked for no
page, on `/#`. A page asked for with a fragment, `/notes#install`, keeps it.
The other providers add nothing, and their sign-ins land on the address as it
was asked for.

## Why

A browser tells no server the fragment, so Authwall never sees `#_=_`, and it
keeps the one it came with over a redirect to an address that has none: Fay
landed on `/notes#_=_`. An app that reads its page from the fragment, as many
single-page apps do, has no page `_=_` and said so. An address with a fragment
of its own, an empty one too, is taken as it is.

Authwall's own pages need none: each drops the fragment as it opens.
