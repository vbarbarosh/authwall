const browser_mark_cookie_name = require('./browser_mark_cookie_name');

const TOKEN_SHAPE = /^[0-9a-zA-Z]{32}$/;

// The mark tokens the request's browser carries, of any account. Every
// cookie of the name is read, all of it: one set from a sibling host comes
// beside the browser's own and must not hide it, however many tokens it
// holds. Anything not shaped as a token is left out; the size of the
// request's headers bounds the rest.
function browser_mark_tokens(req)
{
    const out = [];
    const prefix = `${browser_mark_cookie_name()}=`;
    for (const pair of String(req.headers.cookie ?? '').split(';')) {
        const cookie = pair.trim();
        if (!cookie.startsWith(prefix)) {
            continue;
        }
        for (const token of cookie.slice(prefix.length).split('.')) {
            if (TOKEN_SHAPE.test(token) && !out.includes(token)) {
                out.push(token);
            }
        }
    }
    return out;
}

module.exports = browser_mark_tokens;
