# Stop with WebSockets open exits 0

Ann deploys a new version while Bea's page of the app holds two
WebSockets open through Authwall: `docker stop` sends Authwall SIGTERM.
Another page of Bea's follows an event stream that never ends, and a
third asks for a WebSocket just as the stop begins.

## Expected

The two WebSockets close at once, at Bea's end and at the app's, and
Authwall exits 0 within a few seconds, "[express_run] closed" its last
line. The event stream has five seconds to end, then it is cut, and
Authwall exits 0 the same way. The WebSocket asked for once the stop
began is not let in: its connection closes with no answer, and the app
never sees it.

## Why

The server's close waits for every upgraded socket, and nothing closed
them: every stop with a WebSocket open waited ten seconds and exited 1,
like a crash, in its exit code, its log and Sentry. An answer that never
ends held the stop the same way. A stop with a request in flight, with
no WebSocket, is `stop_with_a_request_in_flight_exits_0.md`.
