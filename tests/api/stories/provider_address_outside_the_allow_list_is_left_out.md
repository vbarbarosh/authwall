# Provider address outside the allow list is left out

Authwall allows `corp.test` alone. Mia's GitHub account lists two
addresses, both verified: mia@corp.test, her work one, and mia@home.test.
She presses "Continue with GitHub".

## Expected

Mia is in. Her account holds mia@corp.test alone, confirmed: mia@home.test
is not stored, shown or mailed, and it reaches no account, neither one
that holds it confirmed nor one that holds it unconfirmed. A connect from
her profile keeps the same addresses.

A deny rule that names one of her addresses turns her away, by the
address or by its domain, in every spelling the deny lists cover: a deny
on mia@home.test refuses mia+gh@home.test, and one on home.test refuses
mia@eu.home.test. A GitHub account whose corp.test address GitHub
never verified, or one with mia@home.test alone, is refused with "Email
domain is not allowed", as before.

Her session follows the rules as a sign-in does: once corp.test leaves the
allow list, or mia@corp.test is denied, her next request is refused. A
deny rule on mia@home.test added later turns her away at her next GitHub
sign-in; the session she holds stays, for her account holds no such
address.

A GitHub account linked before, which still keeps mia@home.test among the
addresses GitHub gave, is judged as a sign-in is: in by mia@corp.test,
refused once mia@home.test is denied, and its next sign-in keeps
mia@corp.test alone. An account that holds mia@home.test as an address of
its own, from before the allow list, stays refused, as every account
holding an address the rules refuse is.

## Why

Every address a provider gave had to pass the rules, so a person with one
personal address at GitHub was turned away, though GitHub verified her
work address: to get in she had to remove the personal one at GitHub
first (AW-50). An email sign-up gets in by the one corp.test mailbox it
proves; a provider sign-in now needs the same, and nothing less: the
addresses the allow list does not admit stay out of the account.
