# An app's query value or a gateway's header stays out of the log and Sentry

Ben runs Authwall in front of his app, with Sentry on, and collects
Authwall's log. Ann opens a report of the app, whose address carries the
app's own parameters, `api_key` and `signature`; her browser adds a
`Referer` with a `sid`. Ben's nginx repeats the address it saw in
`X-Original-URI`, and the app's script sends `X-Api-Key`. A mail of the
app's holds an unsubscribe link whose whole query is its token,
`/open/unsubscribe?<token>`.

## Expected

Ben's log names every parameter and holds no value of the app's: the
request line reads `api_key=[Filtered]&signature=[Filtered]`, the
`Referer` the same, and the query with no name `[Filtered]`. Sentry is
told of the page that failed and of every request, with none of the
values either: not in the event's URL, its headers or its breadcrumbs,
and not in a span. Of a request's headers Sentry gets the ones the log
writes, `Host`, `Referer` and `User-Agent` here, and no other.

Ben still reads where a sign-in leads back, `return=/open/report`, with
the values that address carries hidden, and the reason a provider gave
for sending Ann back, `error=access_denied`.

## Why

`urlxxx`, which every logged or reported URL goes through, hid the value
of a parameter whose name held `token`, `secret` or `password`, and of
`code` and `state`: Authwall's own. An app names its parameters as it
likes, and `api_key`, `signature`, `sid` and a query with no name went
into the log as sent; the Sentry SDK, which hides some names by itself,
let `signature` and the `Referer` through (AW-149). The event's
sanitizer dropped four headers by name and kept the rest, among them
`X-Original-URI`, the whole address again (AW-100).

A list of names to hide misses the name nobody wrote into it. So the
rule is turned over: every value is hidden but those of `return` and
`error`, and every header is dropped but six: the ones the request log
writes, without the three a gateway adds about the client. A `return`
is read four links deep and hidden whole below that.

A secret an app writes into the path, `/reset/<token>`, is not hidden:
the path is what the log is read for, and Authwall cannot tell such a
part from a page's name.
