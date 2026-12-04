const assert = require('assert');
const config = require('../../../config');
const db = require('../../../db');

// See gateway_check_writes_no_session_row.md.
describe('Gateway check writes no session row | stories', function () {

    it('writes no row for a check, a page or its file, made with no cookie', async function () {
        config.public_paths = ['/robots.txt'];
        for (const [path, headers] of [
            ['/auth/sidecar', {'x-original-uri': '/robots.txt'}],
            ['/auth/sidecar', {'x-original-uri': '/notes'}],
            ['/auth/sign-in', {accept: 'text/html'}],
            ['/auth/logo.svg', {}],
        ]) {
            const response = await fetch(config.public_url + path, {headers, redirect: 'manual'});
            assert.strictEqual(response.headers.get('set-cookie'), null, path);
        }
        assert.deepStrictEqual(await db('sessions').pluck('id'), []);
    });

    it('starts the session at /auth/status, and Ann signs in with its token', async function () {
        await this.add_user({username: 'ann', password: 'pass-1234-ann'});
        const status = await this.http_get_json('/auth/status');
        const sessions = await db('sessions').select('custom');
        assert.strictEqual(sessions.length, 1);
        assert.strictEqual(JSON.parse(sessions[0].custom).csrf_token, status.csrf_token);

        await this.http_post_json('/auth/sign-in', {username: 'ann', password: 'pass-1234-ann'});
        assert.strictEqual((await this.http_get_json('/auth/status')).authenticated, true);
    });

});
