const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');

// See page_runs_its_own_script_alone.md. That a theme's page of another name
// is still sent is tried by theme_file_never_answers_for_a_route.test.js.
describe('Page runs its own script alone | stories', function () {

    it('sends each view of Ann\'s page with a nonce of its own, which alone is let in', async function () {
        const nonces = [];
        for (let i = 0; i < 2; ++i) {
            const {headers, data} = await axios.get('/auth/sign-in', {baseURL: config.public_url});
            const tags = data.match(/<(script|style)\b[^>]*>/g);
            const [, nonce] = tags[0].match(/ nonce="([0-9a-zA-Z]{24})"/);
            assert.deepStrictEqual(tags.map(v => v.includes(` nonce="${nonce}"`)), [true, true], tags.join(' '));
            const directives = headers['content-security-policy'].split('; ');
            assert.deepStrictEqual(directives.filter(v => /^(script|style)/.test(v)), [`script-src 'nonce-${nonce}'`, `style-src 'nonce-${nonce}'`]);
            nonces.push(nonce);
        }
        assert.notStrictEqual(nonces[0], nonces[1]);
    });

    it('answers for the page\'s file, however it is spelled, as for a file that is not there', async function () {
        for (const url of ['/auth/spa.html', '/auth/spa', '/auth/%73pa.html', '/auth//spa.html', '/auth/nope.html']) {
            const answer = await axios.get(url, {baseURL: config.public_url, maxRedirects: 0, validateStatus: null});
            assert.deepStrictEqual([answer.status, answer.headers.location], [302, `/auth/sign-in?return=${encodeURIComponent(url)}`], url);
        }
    });

});
