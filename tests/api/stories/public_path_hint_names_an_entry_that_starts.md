# Public path hint names an entry that starts

Ann makes her app's scripts public and writes them as in a `.gitignore`:

```
AUTHWALL_PUBLIC_PATHS=*.js
```

The start stops and tells her to write `/*.js`. She does, and the start
stops again, now for the `*`. So do `lib/*.js`, `/a/*x?y`, `/%2A.js` and
`a//b`, each sent on to an entry that is refused in turn.

## Expected

The start names an entry to write only when that entry starts.
Otherwise it names, at the first stop, the reason no rewrite helps:
`AUTHWALL_PUBLIC_PATHS: "*.js" never matches a request,
since "*" stands for the rest of a path only as a final "/*", as in "/lib/*"`.
An entry with several faults, as `a?b`, is told the entry that fixes
them all, `/a`.
`lib/*` is still told to write `/lib/*`, and `/lib/*` starts.

## Why

Each fix (a leading `/`, no query, the path decoded) was written from
the entry without checking the result. The fix is now checked as an
entry itself, and named only when it would start.
