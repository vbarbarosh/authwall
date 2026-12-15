# A setting that would mislead stops the start

Ann sets Authwall up from her notes: `AUTHWALL_COOKIE_DOMAIN=myapp.test:3000`,
the address her browser shows, or `other.test`, her other site's, beside
`AUTHWALL_PUBLIC_URL=https://notes.myapp.test`; a Sentry DSN copied in
part; a history kept for half a day, `history_days: 0.5`, in
`config/settings.yaml`; and `AUTHWALL_RATE_LIMITING=off`, as every other
switch of Authwall takes it.

## Expected

Each stops the start, on a line that names the variable or the setting
and says what to write: a domain name alone, one that holds the public
URL's host; a DSN copied whole, or none, the line holding no part of the
value she set, for a DSN carries its project's key; a whole number of
days, 0 to keep them forever; `0` to turn rate limiting off, or nothing.
A domain name that holds the public URL's host, a DSN, whole days, `0`
or a word for on start as before; so does each left unset. With
`AUTHWALL_PUBLIC_URL` unset, any domain name starts: the default names no
host a browser uses, and Authwall reached by a name of the cookie domain
signs her in as before.

## Why

Each started, and did something else than it said. With a port in the
cookie domain no cookie could be set, and nobody signed in, while the
health check answered 200. With her other site's domain the browser kept
no cookie, and every sign-in answered 200 with nobody signed in after.
Sentry turned the part of a DSN down and sent nothing, while the start's
summary said "Sentry: enabled". Half a day was read as 0, kept forever,
and `abc` as the default. `off` kept rate limiting on: taking it for off
now would turn the limits off where they run today, with no word, so it
stops the start instead.
