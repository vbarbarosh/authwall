const is_landing_asked = require('../is_landing_asked');

// The SPA posts with fetch and asks for its landing (X-Authwall-Landing: ask):
// a fetch that followed the redirect loaded the landing before the page opened
// it, twice in all, and never reached a subdomain return, which the page's
// connect-src 'self' refuses (AW-32). Such a post gets {next} instead of the
// redirect, and the page goes there itself, once. The browser's own forms and
// links send no such header and keep the redirect. A post only: the sidecar's
// check is a GET, and a client's header there turned the redirect of a check
// that failed into a 200, which the gateway takes as let through.
function landing_middleware(req, res, next)
{
    if (is_landing_asked(req)) {
        res.redirect = function (...args) {
            res.json({next: args.at(-1)});
        };
    }
    next();
}

module.exports = landing_middleware;
