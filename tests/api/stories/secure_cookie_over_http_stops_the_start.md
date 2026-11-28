# Secure cookie over http stops the start

Ann puts Authwall on `http://auth.example.com` for now, meaning to add
HTTPS later, and sets `AUTHWALL_COOKIE_SECURE=true` from a checklist.
Bea opens the sign-in page and signs in.

## Expected

The start stops with a non-zero exit, on a line that names both
variables: "AUTHWALL_COOKIE_SECURE=true needs an https://
AUTHWALL_PUBLIC_URL: browsers keep no Secure cookie from
http://auth.example.com". `http://localhost` stops too. An `https://`
public URL, or an `http://` one with the cookie left to its default,
loads as before.

## Why

A `Secure` cookie from a plain-http site is dropped by the browser
without a word, so nobody can sign in and nothing says why: the health
check answers 200 and the log shows a sign-in that worked. A loopback
host is no exception, since one engine of three drops it there too.
