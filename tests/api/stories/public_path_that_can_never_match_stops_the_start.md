# Public path that can never match stops the start

Ann serves her app's scripts to visitors who have not signed in.
She writes the folder as she would in a `.gitignore`:

```
AUTHWALL_PUBLIC_PATHS=/favicon.ico,lib/*
```

Or `/lib/*.js`, `/lib/**`, `/pricing?plan=pro`, `/docs/../lib/*`,
or a file name as the address bar shows it, `/files/report%202026.pdf`.

## Before

Run on `c60fb34`: the start went on, and named none of them.
`lib/*` was dropped, and the summary listed one public path.
The others were kept as exact paths that no request has:
requests are matched by their decoded path, without their query,
and a `*` stands for the rest of a path only as a final `/*`.
Every visitor asking for `/lib/app.js` was sent to sign in,
and Ann could only guess why.

## Expected

The start stops before anything else, naming the variable, the entry
and what to write:
`AUTHWALL_PUBLIC_PATHS: "lib/*" never matches a request,
whose path starts with "/": write "/lib/*"`.
The same for `AUTHWALL_OPTIONAL_AUTH_PATHS`,
and for `public_paths` written in `config/settings.yaml`.
Exact paths and `/*` prefixes load as before,
and `/lib/*` opens `/lib/app.js` to a visitor.

## Why

`path_matches` compares an entry with the request's canonical path,
the one `canonical_path` returns.
An entry not in that form can never equal it, nor be its prefix.
`parse_paths` now checks each entry the way requests are matched,
and names the first that cannot match, with the fix when there is one.
