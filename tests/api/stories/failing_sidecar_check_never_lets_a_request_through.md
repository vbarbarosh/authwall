# Failing sidecar check never lets a request through

Ann's app sits behind nginx's `auth_request`, which asks `/auth/sidecar`
before every request and lets it through on any `2xx`. Authwall's
database drops for a moment, and the check fails. Mallory, signed out,
asks for `/admin` and adds `X-Authwall-Landing: ask`, the header the
sign-in page sends with its posts.

## Expected

The failing check answers Mallory as it answers anyone: `500` with the
request's id, never a `2xx`, so nginx does not let the request through.
The check, not the browser, asked: a failure is answered where it was
made, not with a redirect to a sign-in page nobody asked for.
A healthy check with the header admits Ann with her `X-Auth-User`, as
without it. The sign-in page's posts still get their landing as
`{next}`.

## Why

The header turns a redirect into `{"next": …}` with `200`, so the page
can open a landing itself. It applied to every request under `/auth`,
the sidecar's check too: the error's redirect to sign-in became a
`200` with no `X-Auth-User`, and the app got Mallory's request on a
protected path. Only a post now asks for its landing; the check is a
`GET`.
