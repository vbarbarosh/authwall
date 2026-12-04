# Partitioned session cookie copy never loops the page

Ann is signed in, in Chrome, on an https deployment behind nginx. A
script of the app writes Mallory's session into her browser as a
partitioned cookie, for `/private` or for `/`:
`document.cookie = "authwall.sid=<Mallory's>; path=/private; Secure; Partitioned"`.
Chrome keeps it apart from Ann's own and sends both. Ann opens
`/private/notes`.

## Expected

The page opens, and the app gets Ann. The answer to the cookie sent
twice erases each copy Chrome could keep apart with a `Set-Cookie` that
says `Partitioned`, at Authwall's own path too, and leaves Ann's own
cookie. Firefox and Safari get no such eraser. No answer is larger than
nginx reads by default, 4 KB: the erasers that do not fit go in the next
answers, the page opened again each time. A copy still sent when they
are all out is refused with the way out: clear this site's cookies.

## Why

Only a `Set-Cookie` that says `Partitioned` erases a partitioned cookie,
and Authwall sent none: the copy stayed, the page was opened again with
both, and Chrome stopped on "too many redirects" on every page under the
planted path, Authwall's own pages too for a copy at `/`. Firefox and
Safari keep no partitioned cookie apart: there such an eraser at
Authwall's own path erases Ann's own cookie, so it goes only to a browser
that sends `Sec-CH-UA`, Chromium on https or localhost.

One answer for every copy grew with the host's parts, the path's parts
and the two kinds: at a four-part path on a five-part host it was
already 4958 bytes, and nginx answered 502. The erasers now go out in
rounds of at most 2 KB, counted by `authwall.erase`, a cookie Authwall
signs for the page and deletes once the session cookie comes once; one
written by anyone else counts for nothing.
