# A refused domain is refused before the address is looked up

Ann's company let anyone sign up until it set
`AUTHWALL_ALLOWED_DOMAINS=authwall.test`; Ola signed up as
`ola@elsewhere.test` before that and still has her account. Mallory signs
up as `ola@elsewhere.test`, then as `nobody@elsewhere.test`.

## Expected

Both sign-ups read "Email domain is not allowed": the access rules
answer first, and an address they refuse is never looked up, so the
answer is the same whether an account holds it or not. Ann signing up
as `ann@authwall.test`, held by her account already, still reads "Email
already exists".

## Why

The sign-up looked the address up before it asked the access rules, so
`ola@elsewhere.test` read "Email already exists" and
`nobody@elsewhere.test` "Email domain is not allowed": Mallory learned,
one sign-up a name, which addresses outside the allowed domains have an
account. Adding an address and changing it already asked the rules
first.
