const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// See sidecar_answers_the_check_of_a_websocket.md.
describe('Sidecar answers the check of a WebSocket | stories', function () {

    for (const enabled of [true, false]) {
        describe(`AUTHWALL_WEBSOCKETS ${enabled ? 'on' : 'off'}`, function () {

            beforeEach(function () {
                config.websockets.enabled = enabled;
            });

            it('Ann\'s WebSocket is let through as her page is, with her X-Auth-User', async function () {
                await this.sign_in({username: 'ann', password: 'anns-pass'});
                const {user_uid} = await this.http_get_json('/auth/status');
                const cookie = Array.from(this.client.cookies.values()).join('; ');

                assert.deepStrictEqual(await sidecar_check({'Cookie': cookie}), {status: 200, user_uid, redirect: undefined});
                assert.deepStrictEqual(await sidecar_check({'Cookie': cookie, ...WEBSOCKET}), {status: 200, user_uid, redirect: undefined});
            });

            it('a guest\'s WebSocket is refused as a page is', async function () {
                const refused = {status: 401, user_uid: undefined, redirect: '/auth/sign-in?return=%2Frealtime'};

                assert.deepStrictEqual(await sidecar_check({}), refused);
                assert.deepStrictEqual(await sidecar_check(WEBSOCKET), refused);
            });
        });
    }

});

// What a browser sends to open a WebSocket. Caddy's forward_auth passes it on
// with its question.
const WEBSOCKET = {
    'Connection': 'Upgrade',
    'Upgrade': 'websocket',
    'Sec-WebSocket-Version': '13',
    'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
};

// A gateway's question about a request for /realtime.
function sidecar_check(headers)
{
    return new Promise(function (resolve, reject) {
        const req = http.get(new URL('/auth/sidecar', config.public_url), {headers: {'X-Forwarded-Uri': '/realtime', ...headers}}, function (res) {
            res.resume();
            res.on('end', () => resolve({status: res.statusCode, user_uid: res.headers['x-auth-user'], redirect: res.headers['x-auth-redirect']}));
        });
        req.on('error', reject);
    });
}
