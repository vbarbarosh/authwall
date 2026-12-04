# Strict cookie with a provider stops the start

Ann sets `AUTHWALL_COOKIE_SAMESITE=strict` for safety, with sign-in by
Google on. Bea clicks "Sign in with Google", picks her account on
Google's page, and Google's page sends her back to Authwall.

## Expected

The start stops, naming the variable, the providers that are on and the
way out: "AUTHWALL_COOKIE_SAMESITE=strict cannot hold a sign-in with
Google: the way back from a provider is a navigation its page starts,
which carries no SameSite=Strict cookie; set AUTHWALL_COOKIE_SAMESITE=lax,
or turn the providers off with AUTHWALL_FLOWS=username".
Strict with no provider starts, and so does lax with one.

## Why

Like `none` without `Secure`, it is a configuration nothing can satisfy
(notes/decisions.md, "Refusing to start on a configuration nothing can
satisfy"): the operator learns it at the terminal, not from people who
cannot sign in. A magic link and an email link work under strict: their
page loads without the cookie, and its button posts from Authwall's own
page, which carries it.
