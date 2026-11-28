# Authwall token is refused while personal access tokens are off

Ann made a personal access token while the operator had them on, and her
script still sends it. The operator turns personal access tokens off.

## Expected

With tokens off, a token of Authwall's form is still Authwall's: it is
answered `401 Personal access tokens are disabled` on a public path, a
signed-in path and `/auth/status`, as a WebSocket answers it, and it
never reaches the app. The app's own bearer token still reaches it.

## Why

Authwall never hands the app one of its own credentials: not its
session cookie (`upstream_never_sees_the_session_cookie.md`), not a
token. A token it cannot honour is answered 401, as an unknown or a
revoked one is, so the script is told at once that it no longer works;
dropping it in silence would hand it a page as if it had sent nothing.
