const is_public_path = require('./is_public_path');
const sidecar_original = require('./sidecar_original');
const target_path = require('./target_path');

// Authwall's own part of the site, and the gateway's question in it, in
// every spelling the router takes for them. They are never the app's,
// though a public path may cover them, and all but that question need
// their session.
const OWN_PATH = /^\/auth(\/|$)/i;
const SIDECAR_PATH = /^\/auth\/sidecar\/?$/i;

// True for a request answered the same whoever sends it: one for a
// public path of the app, or a gateway's question about one. Its
// session and its personal access token are not looked up, so it needs
// no database. The path is read as the proxy and the sidecar read it
// when they decide: one that only looks public is asked for a sign-in,
// as any other.
function is_public_request(req)
{
    const path = target_path(req.originalUrl);
    if (SIDECAR_PATH.test(path)) {
        return is_public_path(sidecar_original(req, target_path));
    }
    return !OWN_PATH.test(path) && is_public_path(path);
}

module.exports = is_public_request;
