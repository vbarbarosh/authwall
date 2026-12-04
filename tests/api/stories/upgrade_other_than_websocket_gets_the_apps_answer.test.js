const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// See upgrade_other_than_websocket_gets_the_apps_answer.md.
describe('Upgrade other than WebSocket gets the app\'s answer | stories', function () {

    const H2C = {'Connection': 'Upgrade, HTTP2-Settings', 'Upgrade': 'h2c', 'HTTP2-Settings': 'AAMAAABkAARAAAAAAAIAAAAA'};

    // A GET as Java's HttpClient sends it over http://, offering HTTP/2: its
    // answer's status and body, or the error the call ended with.
    function get_offering_h2c(path, headers = {}) {
        return new Promise(function (resolve) {
            const req = http.request(new URL(path, config.public_url), {headers: {...headers, ...H2C}});
            req.on('response', function (res) {
                let body = '';
                res.on('data', v => body += v);
                res.on('end', () => resolve({status: res.statusCode, body}));
            });
            req.on('upgrade', function (res, socket) {
                socket.destroy();
                resolve({status: res.statusCode, upgraded: true});
            });
            req.on('error', e => resolve({error: e.message}));
            req.end();
        });
    }

    for (const websockets of [true, false]) {
        describe(`WebSockets ${websockets ? 'on' : 'off'}`, function () {

            beforeEach(function () {
                config.websockets.enabled = websockets;
                config.personal_access_tokens.enabled = true;
                config.public_paths = ['/lib/*'];
            });

            it('answers a token\'s call with the app\'s page, sent on as a plain request', async function () {
                await this.sign_in({username: 'ann', password: 'pass1234'});
                await this.mark_confirmed({reason: 'pat_create'});
                const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'java'});

                const r = await get_offering_h2c('/api/things', {Authorization: `Bearer ${token}`});

                assert.strictEqual(r.status, 200, JSON.stringify(r));
                const app = JSON.parse(r.body);
                assert.strictEqual(app.url, '/api/things');
                for (const name of ['upgrade', 'http2-settings']) {
                    assert.strictEqual(name in app.headers, false, name);
                }
                assert.doesNotMatch(app.headers.connection ?? '', /upgrade/i);
            });

            it('answers an anonymous call on a public path with the app\'s page', async function () {
                const r = await get_offering_h2c('/lib/api');

                assert.strictEqual(r.status, 200, JSON.stringify(r));
                assert.strictEqual('upgrade' in JSON.parse(r.body).headers, false);
            });
        });
    }

    describe('a caller naming headers in Connection', function () {

        beforeEach(function () {
            config.public_paths = ['/lib/*'];
            config.upstream.mode = 'proxy';
            config.upstream.set_headers = [{name: 'X-App-Secret', value: 's3cret'}];
        });

        it('takes off only its own, never one Authwall sets', async function () {
            const app = await new Promise(function (resolve) {
                const headers = {'Connection': 'keep-alive, X-Hop, X-Forwarded-For, X-App-Secret, X-Authwall-Loop', 'X-Hop': '1'};
                const req = http.request(new URL('/lib/api', config.public_url), {headers});
                req.on('response', function (res) {
                    let body = '';
                    res.on('data', v => body += v);
                    res.on('end', () => resolve(JSON.parse(body)));
                });
                req.end();
            });

            assert.strictEqual('x-hop' in app.headers, false);
            assert.strictEqual(app.headers['x-forwarded-for'], '127.0.0.1');
            assert.strictEqual(app.headers['x-app-secret'], 's3cret');
            assert.ok('x-authwall-loop' in app.headers);
            assert.doesNotMatch(app.headers.connection ?? '', /x-hop/i);
        });
    });

    describe('a WebSocket', function () {

        beforeEach(function () {
            config.websockets.enabled = true;
            config.personal_access_tokens.enabled = true;
        });

        it('still opens with WebSockets on', async function () {
            await this.sign_in({username: 'ann', password: 'pass1234'});
            await this.mark_confirmed({reason: 'pat_create'});
            const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'ws'});

            const r = await this.ws_roundtrip('/ws', {token});

            assert.strictEqual(r.echo, 'ping', JSON.stringify(r));
        });
    });

});
