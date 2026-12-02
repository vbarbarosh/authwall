# Session cookie sent twice never leaves the origin

Mallory runs a page on a sibling subdomain, `blog.corp.test`. It writes her
own session into Ann's browser for `.corp.test`, so Ann's browser now sends
`authwall.sid` twice to `wiki.corp.test`, Authwall's origin. Then Mallory
sends Ann a link to it, `https://wiki.corp.test//evil.test/x`. To Ann it
looks like the wiki's own address, and she opens it.

## Expected

Ann stays on the wiki. A page with the cookie sent twice is opened again
only at an address of Authwall's own origin, as `/private/notes?tab=1`
still is. An address a browser reads as another host, `//evil.test/x`,
`/\evil.test/x` or `///evil.test/x`, is answered `400 Your sign-in cookie
was sent twice`, with the stray copies erased all the same.

## Why

A cookie sent twice was answered by opening the same address again, as
written. To Express `//evil.test/x` is a path, but to a browser it is
another host, so Ann was taken from the wiki's own link to Mallory's site.
With the cookie sent once, the same address goes to the app, so the
planted copy is what opened the way.
