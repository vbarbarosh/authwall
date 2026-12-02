const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// See session_cookie_sent_twice_never_leaves_the_origin.md.
describe('Session cookie sent twice never leaves the origin | stories', function () {

    // Mallory's session, and then Ann's own, each as "authwall.sid=…".
    async function two_sessions(_this) {
        await _this.sign_in({username: 'mallory', password: 'pass1234'});
        const planted = _this.client.cookies.get('authwall.sid');
        _this.client.cookies.clear();
        await _this.sign_in({username: 'ann', password: 'pass1234'});
        const own = _this.client.cookies.get('authwall.sid');
        return {planted, own};
    }

    it('answers 400 to an address a browser reads as another host, the copies erased', async function () {
        const {planted, own} = await two_sessions(this);
        for (const target of ['//evil.test/x', '/\\evil.test/x', '///evil.test/x']) {
            const response = await raw_get(target, `${planted}; ${own}`);
            assert.strictEqual(response.statusCode, 400, target);
            assert.strictEqual(response.headers.location, undefined, target);
            assert.ok(response.headers['set-cookie'].some(v => v.startsWith('authwall.sid=; Path=/') && v.includes('; Max-Age=0')), target);
        }
    });

    it('opens a page of the origin again at its address', async function () {
        const {planted, own} = await two_sessions(this);
        const response = await raw_get('/private/notes?tab=1', `${planted}; ${own}`);
        assert.strictEqual(response.statusCode, 302);
        assert.strictEqual(response.headers.location, '/private/notes?tab=1');
    });

});

// A GET of the target as written: fetch would turn "\" into "/".
function raw_get(target, cookie)
{
    const url = new URL(config.public_url);
    return new Promise(function (resolve, reject) {
        const req = http.get({host: url.hostname, port: url.port, path: target, headers: {Cookie: cookie}}, function (res) {
            res.resume();
            res.on('end', () => resolve(res));
        });
        req.on('error', reject);
    });
}
