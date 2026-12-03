# Page gone while running answers 500 with its id

Ben runs Authwall with a theme. While it runs, its `spa.html` is
removed, or replaced by a link that leads out of the folder. Ann opens
the sign-in page; Bea, signed in, opens her profile.

## Expected

Each reads `500 An error occurred [req_…]`. The log line under that id
names the file, and Sentry hears of it. Bea's profile answers at once,
never a redirect back to itself.

## Why

The answer was `200 Empty page` and a setting's name: a visitor could do
nothing with it, and the log and Sentry never heard of it. Thrown, it
reaches the one error handler. That handler sent a failing page to the
signed-in person's profile, so the profile, failing too, was sent to
itself without end; a page that would be sent to itself is answered
where it is.
