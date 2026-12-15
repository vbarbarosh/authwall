# Recipes carry the socket and the browser's scheme

Olga runs her chat app and her wiki behind Authwall and the nginx recipe
(`docs/examples/authwall-proxy-nginx`), with `AUTHWALL_WEBSOCKETS=true`,
or behind the Caddy recipe, or the recipe "Several apps, one sign-in";
TLS ends at a load balancer in front of Authwall, as their READMEs say.
Ann opens the chat at `https://apps.mydomain.test` and its page opens a
WebSocket. Ben runs the nginx sidecar example behind a TLS terminator,
as its README says.

## Expected

Ann's socket opens and the app answers on it. The apps get the scheme,
host and port Authwall saw, `https` among them, and Ann's address first
in `X-Forwarded-For`. Behind the sidecar, Authwall and the app are told
`https` once Ben takes the scheme from the terminator by the line the
example names, and Authwall is told the host with the port the browser
wrote.

## Why

Run with real nginx and Caddy, the recipes as they were: Authwall took
the socket, and nginx sent the app a plain `GET`, emptying `Connection`
and never asking an upgrade, so no socket opened. nginx and Caddy each
put their own view of Authwall's connection in `X-Forwarded-Proto`, so
an `https://` visit reached the app as `http`; Caddy put Authwall's
address in `X-Forwarded-For` for every client. The nginx sidecar told
Authwall and the app `http` behind the terminator, and gave Authwall the
host without its port. An app that builds its links from the scheme
would write `http://` ones, and one that sends an `http` visit on to
`https` would send the browser round without end. nginx and Caddy cannot
run in this suite, so its test reads their configs.
