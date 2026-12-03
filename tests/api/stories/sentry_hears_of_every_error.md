# Sentry hears of every error

Ben runs Authwall with Sentry on. Ann types a wrong password on the
sign-in page. Her script sends a personal access token, and tokens are
off. Then Ben's app behind stops answering, and Ann opens a page of it.
Signed out, her page opens a WebSocket. Later she signs up while Ben's
mail service fails.

## Expected

The page says "Invalid username or password", and the script reads
`401 Personal access tokens are disabled`, as before. The page of the
app reads `502 Upstream service unavailable`, as text, and the
WebSocket is refused `401 Unauthorized`, as before. Her sign-up goes on
to the page that says her mail is sent, as before. Ben's Sentry gets an
event for each, the 502's with why the app did not answer, and the
mail's with why it did not leave.

## Why

`error_handler` is the one place an error ends: it logs it, sends it to
Sentry, and answers it. Sentry heard only of an error of status 500 and
up, or of none: its own handler sent no other, and a filter dropped
every `UserFriendlyError`. A refusal to a script, the 502 and a
WebSocket's refusal were written straight to the answer, past the
handler, so Sentry never saw them. A mail sends after the page has its
answer, so its error has none to give: it was logged by its message
alone. It goes to the handler's log line and Sentry now, as every error
does, and the work goes on.
