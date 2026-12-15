# Refused session reaches the sign-in page

Ann is signed in as `ann@corp.test` and has a page of the app open,
`/private?page=2`. The admin adds `ann@corp.test` to
`AUTHWALL_DENIED_EMAILS` and restarts Authwall. Ann reloads the page. She
also has another account, `ann@home.test`, which no rule refuses.

The same app sits behind nginx or Caddy with Authwall as its sidecar.

## Expected

The page sends Ann's browser to sign in, and the sign-in page opens: it
says *"Email is not allowed"*, and its form signs her in as
`ann@home.test`, back to `/private?page=2`. Her refused session stays
stored, as before.

Behind the gateway, the sign-in page the sidecar names opens the same
way.

## Why

The sign-in page sent a session with an account on to its `return`,
whether the access rules admitted the account or not, and the page sent
it back to sign in: the browser went round between the two until it
gave up with "too many redirects". Ann saw the browser's error, never
the reason, and could reach no form to sign in with another account.
The sign-in page now sends on only a session the rules admit, the one
`/auth/status` calls `authenticated`; a refused one gets the page.
