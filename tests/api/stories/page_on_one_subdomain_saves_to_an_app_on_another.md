# Page on one subdomain saves to an app on another

Ann works in the wiki at `wiki.myapp.test`, behind the Authwall of the
recipe "Several apps, one sign-in": one sign-in for every
`*.myapp.test`. She presses Save, and the page sends JSON to the notes
API at `notes.myapp.test`, with her cookies. A page on `evil.test`, open
in another tab, tries the same.

## Expected

Ann's note is saved. Before it, the browser asks whether the page may
send it (a CORS preflight, an `OPTIONS` with no cookies); Authwall
answers yes for a page that shares its sign-in, on its own host or under
its cookie domain, with the same scheme. The app never sees the question.
The page on `evil.test` gets an answer that lets nothing through, and the
app is not asked either.

## Why

The question carries no cookies, so Authwall sent it to sign-in, and the
browser never sent the save: "Failed to fetch". Passing it to the app
would not do: an app that answers `OPTIONS` as it answers `GET`, as a PHP
page does, would hand a stranger's question its private page. The save
that follows is checked as any request, and the app answers it with its
own CORS headers.
