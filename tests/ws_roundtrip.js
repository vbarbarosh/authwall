const WebSocket = require('ws');

// Open a WebSocket through Authwall, capture the headers the upstream received,
// send one message, and resolve once it echoes back. On a rejected upgrade it
// resolves with {opened: false, status} instead of throwing. Either answer's
// Set-Cookie headers are in set_cookie.
function ws_roundtrip(public_url, path, {token = null, headers = {}, message = 'ping', timeout_ms = 4000} = {})
{
    return new Promise(function (resolve) {
        const request_headers = {...headers};
        if (token) {
            request_headers.Authorization = `Bearer ${token}`;
        }
        const socket = new WebSocket(public_url.replace(/^http/, 'ws') + path, {headers: request_headers});
        const result = {opened: false, status: null, set_cookie: [], upstream_headers: null, echo: null, error: null};
        const timer = setTimeout(roundtrip_finish, timeout_ms, 'timeout');

        socket.on('upgrade', function (res) {
            result.status = res.statusCode;
            result.set_cookie = res.headers['set-cookie'] ?? [];
        });
        socket.on('open', () => result.opened = true);
        socket.on('unexpected-response', function (req, res) {
            result.status = res.statusCode;
            result.set_cookie = res.headers['set-cookie'] ?? [];
            roundtrip_finish(`non-101 ${res.statusCode}`);
        });
        socket.on('message', function (data) {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'upstream_open') {
                result.upstream_headers = msg.headers;
                socket.send(message);
            }
            else if (msg.type === 'echo') {
                result.echo = msg.data;
                roundtrip_finish();
            }
        });
        socket.on('error', e => roundtrip_finish(e.message));

        function roundtrip_finish(error = null) {
            if (roundtrip_finish.done) {
                return;
            }
            roundtrip_finish.done = true;
            clearTimeout(timer);
            if (error && !result.error) {
                result.error = error;
            }
            try {
                socket.close();
            }
            catch {
            }
            resolve(result);
        }
    });
}

module.exports = ws_roundtrip;
