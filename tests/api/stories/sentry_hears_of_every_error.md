# Sentry hears of every error

Ben runs Authwall with Sentry on. Ann types a wrong password on the
sign-in page. Her script sends a personal access token, and tokens are
off.

## Expected

The page says "Invalid username or password", and the script reads
`401 Personal access tokens are disabled`, as before. Ben's Sentry gets
an event for each.

## Why

`error_handler` is the one place an error ends: it logs it, sends it to
Sentry, and answers it. Sentry heard only of an error of status 500 and
up, or of none: its own handler sent no other, and a filter dropped
every `UserFriendlyError`. A refusal to a script was written straight
to the answer, past the handler, so neither Sentry nor the log saw it.
