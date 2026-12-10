# Account removal counts only providers that are on

Ann ran Authwall with Google, then turned it off. Eve signed up with
Google and has no password; the address Google gave is the account's
primary.

## Expected

Removing the account asks one way, the code mailed to the primary
address, and then removes it. While Google is on, it asks two, the code
and a sign-in with Google, as before.

## Why

Removing the account takes two different ways when the account has two.
A linked provider counted as one even while it was off, when its sign-in
route is not mounted: Eve gave the code, was asked for a second way, and
the only one left, a sign-in with Google, was answered 404 Not Found.
The account could not be removed until Ann turned Google on again. A
provider now counts only while it is on.
