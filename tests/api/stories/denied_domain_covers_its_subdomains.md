# Denied domain covers its subdomains

The operator keeps a contractor out with `AUTHWALL_DENIED_DOMAINS=evil.test`.
The contractor's mail also runs at `mail.evil.test` and `a.b.evil.test`,
domains `evil.test` owns. GitHub sign-in is on.

## Expected

Every way in at a subdomain of `evil.test` is refused as `evil.test`
itself is: Eve's sign-up as `eve@mail.evil.test`, a magic link to
`eve@a.b.evil.test` and GitHub giving `eve@mail.evil.test` answer "Email
domain is not allowed", nothing is mailed, and a session from before the
rule is sent to sign in. `ann@notevil.test`, whose domain only ends like
the denied one, signs up as before.

An allowed address still wins over a denied domain, at its subdomains
too: with `ann@mail.evil.test` allowed, Ann signs up. An allowed domain
stays exact: with `corp.test` allowed, `bea@eng.corp.test` is refused, as
before.

## Why

A domain's owner runs its subdomains, so a denied domain that let them in
kept nobody out who could add one. The deny check compares the address's
domain with each denied domain and with the domains it holds; it is one
check, `authorize_email`, which every way in and the check of the
addresses an account holds go through. Allow lists are not widened: an
allowed domain admits its own addresses only.
