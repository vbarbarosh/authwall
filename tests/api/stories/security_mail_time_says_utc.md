# Security mail time says UTC

Ben runs Authwall on a server in New York time. Nina, in London, signs
in, and a mail tells her of the new sign-in: "detected on {{date}}".

## Expected

The mail states the time in UTC and says so, "Nov 28, 2026 · 05:53
UTC", whatever the server's zone, as the command line tools already do.

## Why

The mail wrote the server's own hour and named no zone: Nina read 00:53
for a sign-in at 05:53 her time, in the very mail that says "if this was
you, no action is needed". A mail is read in any zone, so its time is in
UTC and says so.
