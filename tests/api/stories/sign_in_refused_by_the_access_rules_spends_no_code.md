# A sign-in the access rules refuse spends no code

Authwall admits `corp.test`, and the operator denies `bad@corp.test`. Bad's
account holds `bad@corp.test` and `good@corp.test`, both confirmed. He asks
for a sign-in mail to `good@corp.test` and types its code twice, or opens
its link twice. Then the operator lifts the rule, and Bad tries the same
code, or the same link, once more.

## Expected

Each try while the rule stands reads "Email is not allowed", the first and
the second alike. Once the rule is lifted, the same code or link signs Bad
in.

## Why

Sign-in checks every address the account holds
([sign_in_checks_the_whole_account.md](sign_in_checks_the_whole_account.md)),
and it checked them after the code or link was spent: the second try read
"Invalid or expired code", or "Invalid or expired magic link", and so did
the try after the rule was lifted. An address the rules refuse itself is
refused before the spend, and the code stays as it was. The account's
other addresses are now checked in the same step that spends the code: a
refusal leaves it unspent.
