const BadRequest = require('../errors/classes/BadRequest');
const allowed_return_url = require('../allowed_return_url');
const config = require('../../../config');
const const_cookie = require('../const/const_cookie');
const is_origin_form = require('../is_origin_form');
const net = require('net');
const session_cookie_count = require('../session/session_cookie_count');

// The deepest page whose stray copies are erased and which is opened again:
// a deeper one is refused, so the answer's headers stay small.
const ERASE_DEPTH = 4;

// The gateway's own question keeps its answer, 401 (AW-131): nginx and Caddy
// read anything else as a failure of Authwall.
const SIDECAR_PATH = '/auth/sidecar';

// A script of an app behind Authwall can write a second authwall.sid for a
// path of its choosing, and a sibling subdomain one for a parent domain; the
// browser then sends both, that one first, and the request was decided by it:
// the person was handed to the app as someone else. Such a request is never
// decided by either. The answer erases every copy the browser could have sent
// but Authwall's own (its domain and path), and a page is opened again at the
// same address, where the person's own cookie is the only one left; never
// one a browser reads as another host, as "//evil.test/x", a path to Express.
// Anything else is refused, erased all the same, and never reaches the
// session, which would write a cookie of its own over the person's.
function session_cookie_twice_middleware(req, res, next)
{
    if ((session_cookie_count(req.headers.cookie) < 2) || (req.path === SIDECAR_PATH)) {
        next();
        return;
    }

    const segments = req.path.split('/').filter(Boolean);
    res.append('Set-Cookie', stray_session_cookie_erasers(req.hostname, segments));
    const again = is_origin_form(req.originalUrl) ? allowed_return_url(req.originalUrl) : null;
    if ((req.method === 'GET') && (segments.length <= ERASE_DEPTH) && again) {
        res.redirect(again);
        return;
    }
    next(new BadRequest('Your sign-in cookie was sent twice: the extra one is erased, try again'));
}

// A Set-Cookie that deletes authwall.sid for every domain and path a copy
// sent to this host and path can have, but Authwall's own: the host alone
// and each parent domain; "/" and each leading part of the path, with and
// without its slash.
function stray_session_cookie_erasers(hostname, segments)
{
    const domains = [null];
    if (!net.isIP(hostname)) {
        const labels = hostname.split('.');
        for (let i = 0; i < labels.length - 1; i++) {
            domains.push(labels.slice(i).join('.'));
        }
    }

    const paths = ['/'];
    for (let i = 1; i <= segments.length; i++) {
        const path = `/${segments.slice(0, i).join('/')}`;
        paths.push(path, `${path}/`);
    }

    const own_domain = config.cookie.domain?.replace(/^\./, '') ?? null;
    const secure = config.cookie.secure ? '; Secure' : '';
    const out = [];
    for (const domain of domains) {
        for (const path of paths) {
            if ((domain === own_domain) && (path === config.cookie.path)) {
                continue;
            }
            const domain_attribute = domain ? `; Domain=${domain}` : '';
            out.push(`${const_cookie.session}=; Path=${path}${domain_attribute}; Max-Age=0; HttpOnly${secure}`);
        }
    }
    return out;
}

module.exports = session_cookie_twice_middleware;
