# Unset header is removed in its underscore spelling

The operator runs a PHP app behind Authwall that trusts `Remote-User`,
and has Authwall set the role itself,
and drop `Remote-User` from clients:

```
AUTHWALL_SET_HEADERS=X-Role=viewer
AUTHWALL_UNSET_HEADERS=Remote-User
```

Mallory sends `X_Role: admin` and `Remote_User: admin`,
over HTTP and over a WebSocket.

## Before

Run on `eebbdfd`: the app received `x_role: admin`
beside `x-role: viewer`, and `remote_user: admin`,
over HTTP and over the WebSocket upgrade alike.
PHP and Apache read `Remote_User` as `Remote-User` (AW-83).

## Expected

The app receives `x-role: viewer` alone: no `x_role`, no `remote_user`,
over HTTP and a WebSocket upgrade.

## Why

A rule names a header, and the app reads both spellings as that header:
a rule kept to the dash spelling let a client's copy through beside it.
