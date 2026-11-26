# A mistyped URL stops the start

The operator deploys Authwall and writes its public address
the way the browser's address bar shows it, with no scheme:

```
AUTHWALL_PUBLIC_URL=auth.example.com
```

Or ends it with a slash, or mistypes the upstream's address,
`http//ann:S3CRET@internal:8080`, or a provider's callback.

## Before

Run on `c509166`: with `auth.example.com` the start went on
and the port answered. Every page led to `/auth/sign-in`,
which answered 500, `TypeError: Invalid URL`.
With a trailing slash, every mailed link began `//auth/`:
a magic link landed on the sign-in page instead of its own.
The mistyped upstream stopped the start, but only once the database
was made, with Node's `TypeError: Invalid URL`: no variable named,
and `input: 'http//ann:S3CRET@internal:8080'`, the password with it.
A provider's redirect URL was never checked:
Authwall handed it to the provider as it was.

## Expected

The start stops before anything else, and names the variable:
`AUTHWALL_PUBLIC_URL must be an http:// or https:// URL,
such as https://auth.example.com`. The same for `AUTHWALL_UPSTREAM_URL`
and each provider's redirect URL, each with an example of its own.
A query or a fragment in the public URL stops it too.
Neither stdout nor stderr holds the value.

A trailing slash is dropped: every mailed link has one slash,
and opens its page.

## Why

A mistake in the configuration is found at the deploy,
by the one who made it, not by a user meeting a 500 later
while the port answers as if all were well.
An upstream URL may carry a password, so no value is printed:
the operator has it in front of them.
