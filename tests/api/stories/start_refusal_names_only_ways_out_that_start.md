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

Bob has Facebook, the same list and no mailer yet. The start stops:
"set AUTHWALL_CONFIRM_EMAIL to link, code or link_and_code".
He sets `link`, and the start stops again:
"AUTHWALL_CONFIRM_EMAIL=link requires a configured mailer".

## Expected

The start names turning flows off only with the list that does it,
tried first: `AUTHWALL_FLOWS=username,magic_link_and_code`.
A list loses the flows refused;
an automatic choice is made again without them:
`AUTHWALL_FLOWS=username` beside Google keys and a strict cookie.
When no such list starts, only the setting is named, and it starts.
With no mailer the start names the mailer, not a mode:
"there is no mailer to send a confirmation: configure a mailer
(AUTHWALL_MAILER)". With one, the start gets through.

## Why

An empty `AUTHWALL_FLOWS` is the automatic choice,
which turns the email flow on again by the mailer,
and a provider by its keys: the flow she took out came back.
A username alone meets no email rule.
The way out is now tried before it is named,
as the public paths' hint is.
A mode named with no mailer is refused where the setting is read,
before any of these checks: the mode alone sent Bob back, not out.
No mailer is a case of its own, asked before the setting:
a mode is named only beside a mailer.
