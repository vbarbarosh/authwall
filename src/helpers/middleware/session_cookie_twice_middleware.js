const BadRequest = require('../errors/classes/BadRequest');
const allowed_return_url = require('../allowed_return_url');
const config = require('../../../config');
const const_cookie = require('../const/const_cookie');
const crypto = require('crypto');
const is_origin_form = require('../is_origin_form');
const net = require('net');
const session_cookie_count = require('../session/session_cookie_count');

// The deepest page whose stray copies are erased and which is opened again:
// a deeper one is refused.
const ERASE_DEPTH = 4;

// The most one answer carries in erasers, in bytes: nginx reads an answer's
// headers into 4 KB by default and answers 502 to a larger one. The rest go
// in the next answers, a round each, the page opened again every time.
const ERASE_BYTES = 2048;

// How long a round count lasts, in seconds: a browser opens the page again
// at once.
const ERASE_ROUND_MAX_AGE = 60;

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
// session, which would write a cookie of its own over the person's. Erasers
// that do not fit one answer go in the next ones, counted by a signed cookie;
// a copy left when they are all sent is refused with the way out.
function session_cookie_twice_middleware(req, res, next)
{
    const round = erase_round_from_request(req);
    if ((session_cookie_count(req.headers.cookie) < 2) || (req.path === SIDECAR_PATH)) {
        if (round !== null) {
            res.append('Set-Cookie', erase_round_cookie(null));
        }
        next();
        return;
    }

    const segments = req.path.split('/').filter(Boolean);
    const rounds = in_rounds(stray_session_cookie_erasers(req.hostname, segments, 'sec-ch-ua' in req.headers));
    const index = round ?? 0;
    if (index >= rounds.length) {
        res.append('Set-Cookie', erase_round_cookie(null));
        next(new BadRequest('Your sign-in cookie was sent twice and a copy of it could not be erased: clear this site\'s cookies in your browser, then sign in again'));
        return;
    }

    res.append('Set-Cookie', [...rounds[index], erase_round_cookie(erase_round_value(req, index + 1))]);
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
// without its slash. A browser that keeps a partitioned cookie apart, the one
// that sends Sec-CH-UA (Chromium, on https or localhost), gets for each of
// them, Authwall's own too, one that says Partitioned: no other erases it.
// Firefox and Safari keep no partitioned cookie apart and would read it as an
// eraser of the person's own.
function stray_session_cookie_erasers(hostname, segments, partitioned)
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

    const own_domain = config.cookie.domain ? config.cookie.domain.replace(/^\./, '') : null;
    const secure = config.cookie.secure ? '; Secure' : '';
    const out = [];
    for (const domain of domains) {
        for (const path of paths) {
            const domain_attribute = domain ? `; Domain=${domain}` : '';
            if ((domain !== own_domain) || (path !== config.cookie.path)) {
                out.push(`${config.cookie.name}=; Path=${path}${domain_attribute}; Max-Age=0; HttpOnly${secure}`);
            }
            if (partitioned) {
                out.push(`${config.cookie.name}=; Path=${path}${domain_attribute}; Max-Age=0; Secure; Partitioned`);
            }
        }
    }
    return out;
}

// The erasers cut into answers of at most ERASE_BYTES each, "Set-Cookie: "
// and the line's end counted; none when there is nothing to erase.
function in_rounds(erasers)
{
    let bytes = ERASE_BYTES;

    const out = [];
    for (const eraser of erasers) {
        const size = eraser.length + 14;
        if (bytes + size > ERASE_BYTES) {
            out.push([]);
            bytes = 0;
        }
        out.at(-1).push(eraser);
        bytes += size;
    }
    return out;
}

// The round this answer is, from the cookie Authwall wrote with the last
// one; null when there is none, or none Authwall signed for this page.
function erase_round_from_request(req)
{
    const values = String(req.headers.cookie ?? '').split(';').map(v => v.trim()).filter(v => v.startsWith(`${const_cookie.erase_round}=`)).map(v => v.slice(const_cookie.erase_round.length + 1));
    if (!values.length) {
        return null;
    }
    for (const value of values) {
        const round = Number(value.split('.')[0]);
        if (Number.isSafeInteger(round) && (round > 0) && equal_strings(value, erase_round_value(req, round))) {
            return round;
        }
    }
    return 0;
}

// "<round>.<signature>": the round, signed for this host and path, so a
// copy written by anyone else, to skip the rounds, counts for nothing.
function erase_round_value(req, round)
{
    const signature = crypto.createHmac('sha256', config.secrets.express_session).update(`erase round ${round} ${req.hostname} ${req.path}`).digest('base64url');
    return `${round}.${signature}`;
}

// The Set-Cookie of the round count; with no value, one that deletes it.
function erase_round_cookie(value)
{
    const secure = config.cookie.secure ? '; Secure' : '';
    if (value === null) {
        return `${const_cookie.erase_round}=; Path=/; Max-Age=0; HttpOnly${secure}`;
    }
    return `${const_cookie.erase_round}=${value}; Path=/; Max-Age=${ERASE_ROUND_MAX_AGE}; HttpOnly${secure}; SameSite=Lax`;
}

function equal_strings(a, b)
{
    return (a.length === b.length) && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

module.exports = session_cookie_twice_middleware;
