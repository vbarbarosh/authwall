const assert = require('assert');
const make_config = require('../../../config/make_config');

// See public_path_hint_names_an_entry_that_starts.md.
describe('Public path hint names an entry that starts | stories', function () {

    const STAR = 'since "*" stands for the rest of a path only as a final "/*", as in "/lib/*"';

    // The start's refusal of these variables, or null when they load.
    function refusal(vars) {
        try {
            make_config({...process.env, ...vars});
            return null;
        }
        catch (error) {
            return error.message;
        }
    }

    it('names the real reason, at the first stop, when no rewrite starts', function () {
        for (const [entry, why] of [
            ['*.js', STAR],
            ['lib/*.js', STAR],
            ['/a/*x?y', STAR],
            ['/%2A.js', STAR],
            ['a//b', 'whose path has no "." or ".." segment, no "//" and no "\\"'],
        ]) {
            const message = refusal({AUTHWALL_PUBLIC_PATHS: entry});
            assert.strictEqual(message, `AUTHWALL_PUBLIC_PATHS: "${entry}" never matches a request, ${why}`);
        }
    });

    it('names an entry that starts, for both variables', function () {
        for (const [entry, written] of [
            ['lib/*', '/lib/*'],
            ['a?b', '/a'],
            ['x/%2A', '/x/*'],
            ['files/report%202026.pdf?x', '/files/report 2026.pdf'],
        ]) {
            for (const name of ['AUTHWALL_PUBLIC_PATHS', 'AUTHWALL_OPTIONAL_AUTH_PATHS']) {
                const message = refusal({[name]: entry});
                assert.ok(message.endsWith(`: write "${written}"`), message);
                assert.strictEqual(refusal({[name]: written}), null, written);
            }
        }
    });

});
