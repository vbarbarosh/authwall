# Confirmation off means off

The operator runs Authwall with a mailer and email sign-up, and sets
`AUTHWALL_CONFIRM_EMAIL=off`: nobody should be asked to confirm an
address. Bea signs up by email, or with Facebook.

## Before

Run on `daafbd9`: the sign-up mailed Bea the welcome with a confirmation
link and a code all the same. `AUTHWALL_CONFIRM_EMAIL_REQUIRED` left
unset resolved to required, so with the email flow Bea waited at "check
your email" until she opened the link, on a page that hid the box for
the code her mail carried. With the setting `true`, or with an allow
list beside `off`, Authwall started as well. An address added later was
mailed a link and a code, with no box for the code either. Facebook
under an allow list with no mailer started with confirmation required,
and every Facebook sign-up waited for a mail nobody could send.

## Expected

`off` means off: a sign-up by email or with Facebook gets a plain
welcome, no link and no code, and Bea goes straight in. Left unset,
`AUTHWALL_CONFIRM_EMAIL_REQUIRED` resolves to not required. Set `true`
beside `off`, a typo or `disabled`, the start stops, naming both
settings and the ways out; so does an allow list with email sign-up or
Facebook and `off`, since an allowed address must be confirmed. An
address added later is still confirmed, by its link alone.

## Why

A confirmation that is never sent can never be met, and a setting that
says off must not mail one. An address is a way in and the way back, a
password reset goes to it, so one added later still needs its link;
only the sign-up stops asking. The tester read the configuration and
expected nobody to get in; the mail went out regardless, so the real
fault was that `off` did nothing but hide the code box.
