const WebSocket = require('ws');
const http = require('http');

async function make_echo_server()
{
    const server = http.createServer(function (req, res) {
        // An app page that sets the cookies of its cookie parameters.
        if (req.url.startsWith('/sets-a-cookie?')) {
            res.writeHead(200, {'content-type': 'application/json', 'set-cookie': cookies_from_url(req.url)});
            res.end(JSON.stringify({echo_server: 'authwall_testing_echo_server'}));
            return;
        }

        // An upstream that resets mid-answer: its headers and one chunk, then
        // the connection is gone (AW-76).
        if (req.url === '/reset-mid-body') {
            res.writeHead(200, {'content-type': 'text/plain'});
            res.write('partial', () => res.socket.destroy());
            return;
        }

        // An app that refuses an upload before reading it, as nginx does one
        // over its client_max_body_size, and closes its connection.
        if (req.url === '/refuses-uploads') {
            res.writeHead(413, {'content-type': 'text/plain', connection: 'close'});
            res.end('too big');
            return;
        }
        const chunks = [];
        req.on('data', v => chunks.push(v));
        req.on('end', function () {
            const body = Buffer.concat(chunks).toString();
            res.writeHead(200, {'content-type': 'application/json'});
            res.end(JSON.stringify({echo_server: 'authwall_testing_echo_server', method: req.method, url: req.url, headers: req.headers, body}));
        });
    });

    // WebSocket echo: first announce the headers the upstream received (so tests
    // can assert what Authwall forwarded on the upgrade), then echo each message.
    // The app's cookies ride on its 101 at /sets-a-cookie, and on a 403 that
    // refuses the upgrade at /refuses-with-a-cookie.
    server.wss = new WebSocket.Server({
        server,
        verifyClient: function (info, callback) {
            if (info.req.url.startsWith('/refuses-with-a-cookie?')) {
                callback(false, 403, 'Forbidden', {'set-cookie': cookies_from_url(info.req.url)});
                return;
            }
            callback(true);
        },
    });
    server.wss.on('headers', function (headers, req) {
        if (req.url.startsWith('/sets-a-cookie?')) {
            for (const cookie of cookies_from_url(req.url)) {
                headers.push(`Set-Cookie: ${cookie}`);
            }
        }
    });
    server.wss.on('connection', function (socket, req) {
        socket.send(JSON.stringify({type: 'upstream_open', headers: req.headers}));
        socket.on('message', function (data) {
            socket.send(JSON.stringify({type: 'echo', data: data.toString()}));
        });
    });

    return server;
}

// The Set-Cookie values an app page is asked for: /sets-a-cookie?cookie=a=1&cookie=b=2.
function cookies_from_url(url)
{
    return new URL(url, 'http://upstream').searchParams.getAll('cookie');
}

module.exports = make_echo_server;
