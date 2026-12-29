const urlmod = require('@vbarbarosh/node-helpers/src/urlmod');
const urlparts = require('@vbarbarosh/node-helpers/src/urlparts');

const NESTED_MAX = 4;
const REDACTED = '[Filtered]';
// The two parameters whose value is shown: where a sign-in leads back to,
// and a provider's reason for sending a person back, a code from the short
// list OAuth gives
const SHOWN_PARAMS = new Set(['error', 'return']);

// Authwall's one-time credentials travel as query parameters: magic-link,
// email-verify and email-change tokens, password-reset tokens, and OAuth
// authorization codes. Any URL that reaches a log file, an error reporter, or
// any other lower-trust store has to go through here first — a token in a log
// is a working sign-in credential for whoever can read it.
//
// The app behind has parameters of its own: a key, a signature, a session
// id. Authwall cannot know which of them is a secret, and a list of names
// misses whatever it was not written to expect (AW-149). So every value is
// hidden but those of SHOWN_PARAMS.
//
// Values are replaced rather than removed: `token=[Filtered]` still shows that
// a token was sent, which is the question you are usually asking when reading
// these logs.
//
// A shown value can be a URL itself: a sign-in page's return names the
// confirmation link it came from, token and all (AW-116). It is redacted the
// same way, a few levels deep, and hidden whole below that.
function urlxxx(url)
{
    return redact_query(url, 0);
}

function redact_query(url, depth)
{
    if ((typeof url !== 'string') || !url) {
        return url;
    }

    const search = urlparts(url).search ?? '';
    const changes = {};
    for (const [key, value] of new URLSearchParams(search)) {
        if (!SHOWN_PARAMS.has(key) || (depth >= NESTED_MAX)) {
            changes[key] = REDACTED;
            continue;
        }
        const nested = redact_query(value, depth + 1);
        if (nested !== value) {
            changes[key] = nested;
        }
    }
    // A parameter written with no `=` is all value: `/unsubscribe?<token>`
    const bare = search.slice(1).split('&').filter(v => !v.includes('=')).join('&');
    for (const [key] of new URLSearchParams(bare)) {
        changes[key] = null;
        changes[REDACTED] = '';
    }
    if (!Object.keys(changes).length) {
        // Return the input untouched rather than a re-serialized URL, so
        // normalization does not rewrite every logged line.
        return url;
    }

    return urlmod(url, changes);
}

module.exports = urlxxx;
