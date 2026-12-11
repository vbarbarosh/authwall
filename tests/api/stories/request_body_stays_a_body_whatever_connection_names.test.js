const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// What the client sends as its body: a request of its own.
const BODY = 'GET /private/admin HTTP/1.1\r\nHost: app\r\nX-Auth-User: admin\r\n\r\n';

const SHAPES = [
    {title: 'a GET naming Content-Length in Connection', method: 'GET', headers: {'Connection': 'Content-Length', 'Content-Length': String(BODY.length)}},
    {title: 'a chunked GET naming Transfer-Encoding in Connection', method: 'GET', headers: {'Connection': 'Transfer-Encoding', 'Transfer-Encoding': 'chunked'}},
    {title: 'a GET naming Content-Length in Proxy-Connection', method: 'GET', headers: {'Proxy-Connection': 'content-length', 'Content-Length': String(BODY.length)}},
    {title: 'a DELETE naming Content-Length in Connection', method: 'DELETE', headers: {'Connection': 'content-length', 'Content-Length': String(BODY.length)}},
    {title: 'an OPTIONS naming Content-Length in Connection', method: 'OPTIONS', headers: {'Connection': 'content-length', 'Content-Length': String(BODY.length)}},
    {title: 'a POST naming Content-Length in Connection', method: 'POST', headers: {'Connection': 'content-length', 'Content-Length': String(BODY.length)}},
];

// One anonymous request to a public page with BODY as its body, its headers
// as written: what the app says it got.
function app_request_of(method, headers)
{
    return new Promise(function (resolve, reject) {
        const url = new URL(config.public_url);
        const req = http.request({host: url.hostname, port: url.port, method, path: '/lib/api', headers, agent: false}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString())));
        });
        req.on('error', reject);
        req.end(BODY);
    });
}

// See request_body_stays_a_body_whatever_connection_names.md.
describe('Request body stays a body whatever Connection names | stories', function () {

    beforeEach(function () {
        config.public_paths = ['/lib/*'];
    });

    for (const shape of SHAPES) {
        it(`gives the app ${shape.title} as one request, the body its body`, async function () {
            const app = await app_request_of(shape.method, shape.headers);

            assert.strictEqual(app.method, shape.method);
            assert.strictEqual(app.url, '/lib/api');
            assert.strictEqual(app.body, BODY);
            assert.strictEqual('x-auth-user' in app.headers, false);
        });
    }

    it('still takes off any other header Connection names', async function () {
        const app = await app_request_of('GET', {'Connection': 'X-Hop, Content-Length', 'X-Hop': '1', 'Content-Length': String(BODY.length)});

        assert.strictEqual('x-hop' in app.headers, false);
        assert.strictEqual(app.body, BODY);
    });

});
