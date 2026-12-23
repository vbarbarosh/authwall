# Errors

What a person sees when something goes wrong, how to find that request
in the log, what reaches Sentry, and how the code raises an error.

## What a person sees

On Authwall's own pages, the page says what went wrong in one sentence,
such as "Invalid username or password". An error Authwall did not
expect reads "An error occurred [req_…]": the id names the request in
the log.

A form of the page sends its post with `X-Authwall-Landing: ask`, and the
post is answered in JSON: where the page goes next, `{"next": …}`, or
its refusal, `{"error": …}` with the refusal's status. The form that
sent it says it, and no other tab reads it. A refusal with
`"is_confirmation_asked": true` is of an action that needs the owner:
the page opens "Confirm it is you" for it. An answer of anything else,
such as a Wi-Fi portal's page, a redirect or a gateway's `502`, reads
"The request did not go through, try again", never as done. A form the
browser posts itself, with no script, is redirected, and the page it
lands on says the error.

A request no page shows gets its status and the sentence as plain text:

| The request | The answer |
|---|---|
| a script's token, with personal access tokens off | `401 Personal access tokens are disabled` |
| a body too large to read | `413 The form is too large to send: shorten what you typed` |
| a page of the upstream, which does not answer | `502 Upstream service unavailable` |
| a page of the upstream, which is Authwall itself | `508 Loop Detected: AUTHWALL_UPSTREAM_URL points at Authwall itself` |
| any, when nothing better can be sent | `500 An error occurred [req_…]` |

A WebSocket refused, or failing before the upstream answers, gets its
status line alone, such as `HTTP/1.1 401 Unauthorized`, and the
connection is closed.

An error outside Authwall's pages, such as a database gone while a page
of the app or a script's token is checked, is answered where it was
made: `500 An error occurred [req_…]`, never a redirect to the sign-in
page.

The [sidecar](examples/authwall-sidecar-nginx/README.md)'s `401` and
`403` are no errors: they are its decision, read by nginx `auth_request`
or Caddy `forward_auth`, and carry no body; `X-Auth-Redirect` names where
the gateway sends the browser.

## Finding a request

Every line a request writes to the log carries its id, so one search for
the id a person sends finds the whole request: where it began, the error
with its stack, and how it was answered.

```
[req_z2ufwz5ryurwyqfubwojwa83][+0.0005s][req_begin] GET "/auth/github/callback?code=%5BFiltered%5D&state=%5BFiltered%5D" …
[req_z2ufwz5ryurwyqfubwojwa83][+0.0105s][error_handler] ⚠️ {"status":400, … "stack": …}
[req_z2ufwz5ryurwyqfubwojwa83][+0.0120s][res_close] 302 "Found" pending=0
```

With [`AUTHWALL_LOGGER=daily`](config.md#authwall_logger), search the
day's file:

```sh
grep req_z2ufwz5ryurwyqfubwojwa83 data/logs/app-2026-12-03.log
```

With `stdout`, search where the log is collected, or
`docker logs <container> 2>&1 | grep req_z2ufwz5ryurwyqfubwojwa83`.

The `[error_handler]` line holds the error's stack, and its cause when
it has one, such as the upstream's refused connection.

## What reaches Sentry

With [`AUTHWALL_SENTRY_DSN`](config.md#sentry) set, every error the
error handler meets goes to Sentry, a refusal too, such as a wrong
password. So does an error met where the work goes on with no answer to
give: a mail that does not leave after the page answered, a mail key
[deleted since it worked](config.md#authwall_mailer) or
[a provider's secret](oauth-providers.md#enabling-a-provider), the hourly
removal of old records, the check of an open WebSocket's session. Its
`[error_handler]` line holds the stack. An event carries the request's
id as the tag `authwall.req_uid`, which finds its lines in the log. What
is removed from an event before it is sent:
[Security model](security.md#error-reporting).

## Raising an error in the code

- An error is thrown where its condition is checked. The one error
  handler, `error_handler` in `src/helpers/errors/`, logs it, sends it
  to Sentry and answers it; no code writes an error's answer itself.
- A sentence a person is to read is a `UserFriendlyError` of
  `@vbarbarosh/node-helpers`, or a subclass. With a status, it is
  `HttpError(status, message)` or a class of its kind in
  `src/helpers/errors/classes/`: `BadRequest` 400, `Unauthorized` 401,
  `Forbidden` 403, `NotFound` 404, `Conflict` 409, `TooManyRequests`
  and `TooManyAttempts` 429, `BadGateway` 502, `LoopDetected` 508.
- A sentence is one sentence with no final full stop, its parts joined
  by a colon or a comma: "Code already sent, please wait".
- A sentence that is always the same lives in its class:
  `throw new UserNotFound()`.
- Any other error is unexpected: the person reads "An error occurred
  [req_…]", and the log holds its stack.
- Work that goes on past an error, with no answer to give (a mail sent
  after the page answered, a timer), gives it to `report_error`, beside
  `error_handler`: the handler's log line and Sentry, as for every
  other error.
