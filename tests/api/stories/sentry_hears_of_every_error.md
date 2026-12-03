# Sentry hears of every error

Ben runs Authwall with Sentry on. Ann types a wrong password on the
sign-in page.

## Expected

The page says "Invalid username or password", as before, and Ben's
Sentry gets an event for it.

## Why

`error_handler` is the one place an error ends: it logs it, sends it to
Sentry, and answers it. Sentry heard only of an error of status 500 and
up, or of none: its own handler sent no other, and a filter dropped
every `UserFriendlyError`.
