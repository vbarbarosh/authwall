# Sign-in by mail or a provider comes back to the app it began on

Olga runs one Authwall for her apps under `mydomain.test`, as the recipe
"Several apps, one sign-in" sets it up: `AUTHWALL_PUBLIC_URL` is
`apps.mydomain.test`, and `AUTHWALL_COOKIE_DOMAIN=mydomain.test` gives
one sign-in to `notes.mydomain.test` too. Ann, signed out, opens
`notes.mydomain.test/page?a=1`, asks for a sign-in link, and opens it
on her phone. Bea, on the same page, signs in with Google. Mallory sends
Authwall a `Host` of her own, or a `return` to a site of hers.

## Expected

Ann's mailed link goes to the public URL and lands her on
`notes.mydomain.test/page?a=1`, with the port her browser used; Bea's
Google sign-in lands her on the notes page too. A sign-in begun on the
public URL's own app lands on its path, as before, and without a cookie
domain nothing changes. Mallory's `Host` outside the cookie domain keeps
the path, which lands on the public URL's host, and her `return` to a
site outside it is never mailed nor kept. The sign-in page's
`form-action` lets the form through to the hosts under the cookie domain.

## Why

A mailed link and a provider's callback come back through the public
URL, and the `return` the sign-in carried was a path: it landed on the
public URL's app, the same path of another app. Run with the Caddy and
nginx recipes, the link Ann got landed on `apps.mydomain.test`. Authwall
now takes the path on the host the sign-in began on, and takes a return
to a host under the cookie domain, which the session cookie reaches
already; a host outside it stays refused.
