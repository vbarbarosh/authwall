const assert = require('assert');
const config = require('../../../config');
const http = require('http');

// The domain the client asks for, one of several behind Authwall.
const HOST = 'notes.myapp.test';

// One anonymous GET of a public page asking for HOST, with these headers
// beside it: what the upstream says it got.
function upstream_request_of(headers)
{
    return new Promise(function (resolve, reject) {
        const url = new URL(config.public_url);
        const req = http.request({host: url.hostname, port: url.port, path: '/lib/api', headers: {...headers, 'Host': HOST}, agent: false}, function (res) {
            const chunks = [];
            res.on('data', v => chunks.push(v));
            res.on('end', () => resolve(JSON.parse(Buffer.concat(chunks).toString())));
        });
        req.on('error', reject);
        req.end();
    });
}

// See proxy_mode_keeps_the_host_whatever_connection_names.md.
describe('Proxy mode keeps the Host whatever Connection names | stories', function () {

    beforeEach(function () {
        config.public_paths = ['/lib/*'];
    });

    for (const header of ['Connection', 'Proxy-Connection']) {
        it(`gives the reverse proxy the Host the client asked for when ${header} names Host`, async function () {
            config.upstream.mode = 'proxy';

            const upstream = await upstream_request_of({[header]: 'Host'});

            assert.strictEqual(upstream.headers.host, HOST);
            assert.strictEqual(upstream.headers['x-forwarded-host'], HOST);
        });
    }

    it('still gives the app its own host in direct mode', async function () {
        config.upstream.mode = 'direct';

        const upstream = await upstream_request_of({'Connection': 'Host'});

        assert.strictEqual(upstream.headers.host, new URL(config.upstream.url).host);
    });

});
