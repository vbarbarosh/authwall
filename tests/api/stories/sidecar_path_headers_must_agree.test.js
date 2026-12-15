const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const http = require('http');

// See sidecar_path_headers_must_agree.md.
describe('Sidecar\'s two path headers must agree | stories', function () {

    beforeEach(function () {
        config.public_paths = ['/favicon.ico', '/lib/*'];
    });

    function sidecar(headers) {
        return axios.get('/auth/sidecar', {baseURL: config.public_url, headers, maxRedirects: 0, validateStatus: () => true});
    }

    it('refuses behind Caddy when the client adds X-Original-URI', async function () {
        const r = await sidecar({'X-Forwarded-Uri': '/private/admin', 'X-Original-URI': '/favicon.ico'});
        assert.strictEqual(r.status, 401);
        assert.strictEqual(r.headers['x-auth-user'], undefined);
    });

    it('refuses behind nginx when the client adds X-Forwarded-Uri', async function () {
        const r = await sidecar({'X-Original-URI': 'http://app.test/private/admin', 'X-Forwarded-Uri': '/favicon.ico'});
        assert.strictEqual(r.status, 401);
        assert.strictEqual(r.headers['x-auth-user'], undefined);
    });

    // Each header as given, a name given twice sent twice: its status and
    // X-Auth-User. Node joins the two values with ", ".
    function sidecar_raw(headers) {
        return new Promise(function (resolve, reject) {
            const req = http.request(new URL('/auth/sidecar', config.public_url), {headers: [['Host', new URL(config.public_url).host], ...headers].flat()});
            req.on('response', function (res) {
                res.resume();
                resolve({status: res.statusCode, x_auth_user: res.headers['x-auth-user']});
            });
            req.on('error', reject);
            req.end();
        });
    }

    it('refuses a path header sent twice, by a gateway that adds its own to the client\'s', async function () {
        for (const headers of [
            [['X-Original-URI', '/lib/app.js'], ['X-Original-URI', '/private/x']],
            [['X-Original-URI', '/lib/app.js'], ['x-original-uri', '/private/x']],
            [['X-Forwarded-Uri', '/lib/app.js'], ['X-Forwarded-Uri', '/private/x']],
            [['X-Forwarded-Uri', '/private/x'], ['X-Forwarded-Uri', '/lib/app.js']],
        ]) {
            assert.deepStrictEqual(await sidecar_raw(headers), {status: 401, x_auth_user: undefined}, JSON.stringify(headers));
        }
    });

    it('admits a public path sent twice the same', async function () {
        const r = await sidecar_raw([['X-Forwarded-Uri', '/lib/app.js'], ['X-Forwarded-Uri', '/lib/app.js']]);
        assert.deepStrictEqual(r, {status: 200, x_auth_user: undefined});
    });

    it('admits a public path from either header, or from both when they agree', async function () {
        for (const headers of [
            {'X-Forwarded-Uri': '/favicon.ico'},
            {'X-Original-URI': 'http://app.test/favicon.ico'},
            {'X-Original-URI': 'http://app.test/favicon.ico', 'X-Forwarded-Uri': '/favicon.ico'},
        ]) {
            const r = await sidecar(headers);
            assert.strictEqual(r.status, 200, JSON.stringify(headers));
            assert.strictEqual(r.headers['x-auth-user'], undefined);
        }
    });

});
