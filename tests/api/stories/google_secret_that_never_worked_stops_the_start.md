# Google secret that never worked stops the start

Olga sets Authwall up with passwords, Google, GitHub and Microsoft, and its
mails sent by Resend. She copies Google's secret from another app of hers,
and Resend's key without its last letters.

## Expected

The start stops, and its error names both, one a line:

- "Nobody signs in with Google: it refuses AUTHWALL_GOOGLE_CLIENT_ID and
  AUTHWALL_GOOGLE_CLIENT_SECRET: invalid_client: Unauthorized"
- "No mail leaves: Resend refuses the key in AUTHWALL_RESEND_KEY: API key
  is invalid"

Neither secret is in it. She copies them right, and Authwall starts. In
spring she makes a new secret at Google and copies it in part: the start
stops again, for this one never worked.

Months later she clears old apps in Google's console, and deletes
Authwall's with them. That night the server restarts. Authwall starts, for
the secret worked once, and Ann signs in with her password. The log and
Sentry say at once: "Nobody signs in with Google: it refuses
AUTHWALL_GOOGLE_CLIENT_ID and AUTHWALL_GOOGLE_CLIENT_SECRET:
invalid_client: The OAuth client was not found." They say it again every
day.

A secret that works is a line in the log, `[oauth_secret_accepted]
provider=oauth_github`. Microsoft is not asked: it says nothing of a secret
without a code of its own, which only a person's sign-in brings.

## Why

The first person who pressed "Continue with Google" told it, days later:
she read "An error occurred", and had no password. What stops the start and
what does not is decided as for a mail key
(`mail_key_that_never_worked_stops_the_start.md`).
