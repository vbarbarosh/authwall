# Start refusal names only ways out that start

Ann lets only her company in, `AUTHWALL_ALLOWED_DOMAINS=corp.test`,
with `AUTHWALL_FLOWS=email` and `AUTHWALL_CONFIRM_EMAIL_REQUIRED=false`.
The start stops: "set AUTHWALL_CONFIRM_EMAIL_REQUIRED=true,
or disable the email flow". She takes `email` out of `AUTHWALL_FLOWS`,
and the start stops again with the same words.
So does Facebook beside the same list, told to "disable Facebook".
So does Google beside `AUTHWALL_COOKIE_SAMESITE=strict`,
told to "turn the providers off in AUTHWALL_FLOWS".
Beside `username`, the start stops again, now for the username alone.
With `AUTHWALL_FLOWS` unset, the words never said what to write.

## Expected

The start names turning flows off only with the list that does it,
tried first: `AUTHWALL_FLOWS=username,magic_link_and_code`.
A list loses the flows refused;
an automatic choice is made again without them:
`AUTHWALL_FLOWS=username` beside Google keys and a strict cookie.
When no such list starts, only the setting is named, and it starts.

## Why

An empty `AUTHWALL_FLOWS` is the automatic choice,
which turns the email flow on again by the mailer,
and a provider by its keys: the flow she took out came back.
A username alone meets no email rule.
The way out is now tried before it is named,
as the public paths' hint is.
