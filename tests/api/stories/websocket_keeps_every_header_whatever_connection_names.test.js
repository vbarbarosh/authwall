const assert = require('assert');
const config = require('../../../config');
const crypto = require('crypto');
const http = require('http');

// See websocket_keeps_every_header_whatever_connection_names.md.
describe('WebSocket keeps every header whatever Connection names | stories', function () {

    beforeEach(function () {
        config.websockets.enabled = true;
        config.personal_access_tokens.enabled = true;
        config.upstream.mode = 'proxy';
        config.upstream.set_headers = [{name: 'X-App-Secret', value: 's3cret'}];
    });

    // An upgrade written by hand, its Connection as given (a WebSocket
    // client writes its own): the headers the app got, from the app's first
    // message, or the status of the refusal.
    function upgrade(path, headers) {
        return new Promise(function (resolve) {
            const req = http.request(new URL(path, config.public_url), {headers: {
                'Upgrade': 'websocket',
                'Sec-WebSocket-Version': '13',
                'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
                ...headers,
            }});
            req.on('response', function (res) {
                res.resume();
                resolve({status: res.statusCode});
            });
            req.on('upgrade', function (res, socket, head) {
                let received = Buffer.alloc(0);
                take(head);
                socket.on('data', take);
                function take(chunk) {
                    received = Buffer.concat([received, chunk]);
                    const text = first_text_frame(received);
                    if (text !== null) {
                        socket.destroy();
                        resolve({status: res.statusCode, app_headers: JSON.parse(text).headers});
                    }
                }
            });
            req.on('error', e => resolve({error: e.message}));
            req.end();
        });
    }

    // The text of the server's first frame, once it is whole: unmasked,
    // shorter than 64 KiB.
    function first_text_frame(buffer) {
        if (buffer.length < 2) {
            return null;
        }
        const short_length = buffer[1] & 0x7f;
        const offset = (short_length === 126) ? 4 : 2;
        if (buffer.length < offset) {
            return null;
        }
        const length = (short_length === 126) ? buffer.readUInt16BE(2) : short_length;
        if (buffer.length < offset + length) {
            return null;
        }
        return buffer.subarray(offset, offset + length).toString();
    }

    async function token_and_uid(_this) {
        await _this.sign_in({username: 'mallory', password: 'pass1234'});
        const {user_uid} = await _this.client.get_session();
        await _this.mark_confirmed({reason: 'pat_create'});
        const created = await _this.http_post_json('/auth/personal-access-tokens', {label: 'chat'});
        return {token: created.token, user_uid};
    }

    it('sends the app\'s connection Upgrade alone, and every header Authwall sets', async function () {
        const {token, user_uid} = await token_and_uid(this);

        const r = await upgrade('/chat', {
            'Authorization': `Bearer ${token}`,
            'Connection': 'Upgrade, X-Auth-User, X-Forwarded-For, X-App-Secret, X-Hop',
            'X-Hop': '1',
            'Keep-Alive': 'timeout=5',
            'Proxy-Connection': 'keep-alive',
        });

        assert.strictEqual(r.status, 101, JSON.stringify(r));
        assert.strictEqual(r.app_headers.connection, 'Upgrade');
        assert.strictEqual(r.app_headers.upgrade, 'websocket');
        assert.strictEqual(r.app_headers['x-auth-user'], user_uid);
        assert.strictEqual(r.app_headers['x-forwarded-for'], '127.0.0.1');
        assert.strictEqual(r.app_headers['x-app-secret'], 's3cret');
        for (const name of ['x-hop', 'keep-alive', 'proxy-connection']) {
            assert.strictEqual(name in r.app_headers, false, name);
        }
    });

    it('keeps the handshake whatever Connection names, Proxy-Connection too', async function () {
        const {token} = await token_and_uid(this);

        const r = await upgrade('/chat', {
            'Authorization': `Bearer ${token}`,
            'Connection': 'keep-alive, Upgrade, Host',
            'Proxy-Connection': 'X-Hop, Content-Length',
            'X-Hop': '1',
        });

        assert.strictEqual(r.status, 101, JSON.stringify(r));
        assert.strictEqual(r.app_headers.connection, 'Upgrade');
        assert.strictEqual(r.app_headers.host, new URL(config.public_url).host);
        assert.strictEqual('x-hop' in r.app_headers, false);
    });

});
