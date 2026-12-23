# Page runs its own script alone

Mallory gets markup of his into a page of Authwall that Ann opens: a name
the page forgot to escape, one day, in a list of accounts or in an error.
In it are an image whose `onerror` posts for Ann, a frame with a script, a
link to `javascript:…` and a style that lays his form over hers.

## Expected

None of it runs, and the style is not applied: each view of the page is
sent with a nonce made for it, on the page's own scripts and styles, and its
`Content-Security-Policy` lets in what carries that nonce and nothing else,
`'self'` not among it. The next view has another nonce. The page is sent by
its own addresses alone: `/auth/spa.html`, its file, answers as a file that
is not there, however it is spelled.

Ann's theme is held to the same policy, and her page's script or stylesheet
in a file of its folder is let in by its tag. A page of another name in her
folder, `/auth/hello`, is sent with the policy of everything else.

## Why

Every value from the server is escaped before it is drawn, and no way
around it is known. The policy is the second line, for the day one is
missed, and it was not there: the page's links and buttons had their
handlers in the markup, so `'unsafe-inline'` let every handler run, one
of Mallory's among them (AW-166).

What Mallory's markup does in a browser is tried by
`tests/playwright/page-runs-its-own-script-alone.spec.js`.
