# Token status tells who, not where

Ann signs in to the app on her laptop and on her phone. On the laptop
she makes two personal access tokens: `ci` for her build script, and
`deploy`. The build script sends its token to `GET /auth/status`, to
check whose it is.

## Expected

The build script is told it is Ann: her uid, name and addresses. It is
not told her browser sessions, their IPs, browsers and times, nor her
tokens: `sessions` and `personal_access_tokens` come empty, as
`csrf_token` and `current_session_uid` come null. Ann's laptop still
lists both browsers and both tokens.

## Why

A token is kept in a script or a CI secret and leaks more easily than a
browser. A leaked one acts on the app as Ann, but it must not also tell
where and on what she signs in, nor name her other tokens. Sessions and
tokens are managed from a browser session only, and shown only there.
The lists stay in the answer, empty, so a client that reads the status
keeps its shape.
