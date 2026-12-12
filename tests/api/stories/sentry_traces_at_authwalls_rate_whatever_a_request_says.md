# Sentry traces at Authwall's rate whatever a request says

Ben runs Authwall with Sentry on and sets how many requests it traces,
`AUTHWALL_SENTRY_TRACES_SAMPLE_RATE`. Mallory, a stranger, writes by
hand the two headers a Sentry in a browser adds to a request,
`sentry-trace` and `baggage`: beside the trace they name, they say
whether to trace the request. Ann's page of the shop, which runs a
Sentry of its own in her browser, carries the same two.

## Expected

Ben's rate decides. At one in a million none of Mallory's requests is
traced, whether her `sentry-trace` ends in `-1`, "sampled", or her
`baggage` names the number to hold against the rate. At 1 her request is
traced, though it ends in `-0`, "not sampled". A request that is traced
stays in the trace its header names: Authwall's part of Ann's page shows
in the trace her browser began. Junk in the two headers is answered as
any request is, and Authwall runs on.

## Why

The Sentry SDK continues the trace a request names, and with the trace
it took the sender's word on sampling: the flag that ends `sentry-trace`
and, in `baggage`, a sample rate and the random number it holds against
the rate. One header had a stranger's request traced whatever the rate,
13 spans a request to Ben's Sentry, or kept it out at rate 1.

The SDK reads the two headers as the server emits the request, ahead of
every `request` listener and middleware. Node announces each request
before that, on `http.server.request.start`, a channel of its
`diagnostics_channel` module, the one the SDK finds the server on.
There `trace_headers_cut` leaves of the two headers the trace and its
span; the server's first listener, `trace_headers_restore`, puts them
back as sent, for the app behind. The same cut made by that first
listener came too late: 100 requests of 100 were traced at 0.01.

Both functions run before Express, where an error meets no handler: one
thrown there ended the process 35 ms later. They hold nothing that
throws.
