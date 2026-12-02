# Stop exits 0 while Sentry does not answer

Ann runs Authwall with `AUTHWALL_SENTRY_DSN` set. A firewall between it and
Sentry starts dropping packets: the connection is taken, and no answer ever
comes. Ann deploys a new version, and the orchestrator stops the old one
with SIGTERM.

## Expected

The stop sends what Sentry still had queued, waits three seconds at most
for its answer, and exits 0. With Sentry answering, the stop is as quick as
before.

## Why

The SDK's requests had no deadline, so the one sent as the process ended
stayed open and kept it alive. `Sentry.close` gave up on it but left it
open, and the SDK then sent its report of the failed send as well. Every
stop waited for the ten-second fallback and exited 1, which an
orchestrator counts as a crash.
