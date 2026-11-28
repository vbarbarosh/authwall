# Stop with a request in flight exits 0

Ann deploys a new version while Bea's browser waits for a page of the
app: `docker stop` sends Authwall SIGTERM 300 ms into Bea's request, on
the keep-alive connection a browser keeps.

## Expected

Bea gets her page, and Authwall exits 0, "[express_run] closed" its last
line, the same on a keep-alive connection and with "Connection: close".

## Why

A deploy under traffic is no crash, and its exit code, its log and
Sentry must not say it is one. The stop's handlers write with the logger
taken when Authwall started listening, wherever the close comes from.
Open WebSockets that keep the close from coming at all are AW-99, apart
from this.
