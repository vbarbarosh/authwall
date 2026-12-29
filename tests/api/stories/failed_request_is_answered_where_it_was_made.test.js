const SessionStore = require('../../../src/helpers/session/SessionStore');
const als = require('../../../src/helpers/als');
const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');
const http = require('http');
const {mock} = require('node:test');

// See failed_request_is_answered_where_it_was_made.md.
describe('A request that fails is answered where it was made | stories', function () {

    afterEach(function () {
        mock.restoreAll();
    });

    // From now on, every query of the table fails, as with a database that
    // went away.
    function table_fail(table) {
        const get_db = Object.getOwnPropertyDescriptor(als, 'db').get;
        mock.getter(als, 'db', function () {
            const real_db = get_db.call(als);
            return new Proxy(real_db, {
                apply(target, this_arg, args) {
                    if (args[0] === table) {
                        throw new Error(`The database is gone: ${table}`);
                    }
                    return Reflect.apply(target, this_arg, args);
                },
            });
        });
    }

    function cookie_of(ctx) {
        return Array.from(ctx.client.cookies.values()).join('; ');
    }

    function app_request_send(method, path, headers) {
        return axios({method, url: path, baseURL: config.public_url, headers, data: {}, maxRedirects: 0, validateStatus: () => true});
    }

    // A request whose target is written as given: axios takes
    // //evil.test/… for another host.
    function raw_post_send(path, headers) {
        const {hostname, port} = new URL(config.public_url);
        return new Promise(function (resolve, reject) {
            const req = http.request({hostname, port, path, method: 'POST', headers: {'Content-Type': 'application/json', ...headers}}, function (res) {
                let body = '';
                res.setEncoding('utf8');
                res.on('data', v => body += v);
                res.on('end', () => resolve({status: res.statusCode, headers: res.headers, data: body}));
            });
            req.on('error', reject);
            req.end(JSON.stringify({username: 'ann', password: 'anns-pass-1'}));
        });
    }

    function assert_answered_here(res) {
        assert.strictEqual(res.status, 500, JSON.stringify({status: res.status, location: res.headers.location}));
        assert.strictEqual(res.headers.location, undefined);
        assert.strictEqual(res.headers['set-cookie'], undefined);
        assert.match(res.data, /^An error occurred \[\w+\]$/);
    }

    it('Mallory\'s POST //evil.test/auth/sign-in, while her session cannot be read, is sent nowhere', async function () {
        await this.http_get_json('/auth/status');
        mock.method(SessionStore.prototype, 'get', function (uid, callback) {
            callback(new Error('The database is gone: sessions'));
        });
        assert_answered_here(await raw_post_send('//evil.test/auth/sign-in', {Cookie: cookie_of(this)}));
    });

    describe('with personal access tokens on', function () {

        beforeEach(function () {
            config.personal_access_tokens.enabled = true;
        });

        it('Ann\'s script posts to the app with her token while the database fails: 500, no cookie, no session', async function () {
            await this.sign_in({username: 'ann', password: 'anns-pass-1'});
            await this.mark_confirmed({reason: 'pat_create'});
            const {token} = await this.http_post_json('/auth/personal-access-tokens', {label: 'cli'});
            const sessions_before = (await db('sessions')).length;

            table_fail('personal_access_tokens');
            const res = await app_request_send('post', '/api/orders', {Authorization: `Bearer ${token}`});
            mock.restoreAll();

            assert_answered_here(res);
            assert.strictEqual((await db('sessions')).length, sessions_before);
        });

    });

    it('Ann\'s browser opens a page of the app while her session cannot be read: 500, not the sign-in page', async function () {
        await this.sign_in({username: 'ann', password: 'anns-pass-1'});
        mock.method(SessionStore.prototype, 'get', function (uid, callback) {
            callback(new Error('The database is gone: sessions'));
        });
        assert_answered_here(await app_request_send('get', '/app/page', {Cookie: cookie_of(this)}));
    });

    it('Ann\'s browser opens a page of the app while her addresses cannot be read: 500, and her session holds no error', async function () {
        config.access.allowed_domains = ['authwall.test'];
        await this.sign_in({email: 'ann@authwall.test', password: 'anns-pass-1'});
        const session_before = await this.client.get_session();

        table_fail('user_identities');
        const res = await app_request_send('get', '/app/page', {Cookie: cookie_of(this)});
        mock.restoreAll();

        assert_answered_here(res);
        assert.deepStrictEqual(await this.client.get_session(), session_before);
    });

    it('Ann\'s sign-in page posts while the database fails: it is sent back to itself and shows the error', async function () {
        await this.add_user({username: 'ann', password: 'anns-pass-1'});
        const {csrf_token} = await this.http_get_json('/auth/status');

        table_fail('user_identities');
        const res = await this.client.post_json_no_redirects('/auth/sign-in', {username: 'ann', password: 'anns-pass-1', _csrf: csrf_token});
        mock.restoreAll();

        assert.strictEqual(res.status, 302);
        assert.strictEqual(res.headers.location, config.pages.sign_in);
        assert.match((await this.http_get_json('/auth/status')).error, /^An error occurred \[\w+\]$/);
    });

});
