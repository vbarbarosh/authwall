const SessionStore = require('../../../src/helpers/session/SessionStore');
const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');
const http = require('http');
const make_personal_access_token_secret = require('../../../src/helpers/make_personal_access_token_secret');
const personal_access_token_hash = require('../../../src/helpers/personal_access_token_hash');
const personal_access_token_prefix = require('../../../src/helpers/personal_access_token_prefix');
const random_uid_personal_access_token = require('../../../src/helpers/random/random_uid_personal_access_token');

// A held request ends in an error here, not at the suite's own limit.
const ANSWER_LIMIT_MS = 8000;

// See public_page_opens_signed_in_while_the_database_is_away.md.
describe('Public page opens signed in while the database is away | stories', function () {

    beforeEach(function () {
        config.public_paths = ['/help/*', '/robots.txt'];
        config.optional_auth_paths = ['/news/*'];
        config.personal_access_tokens.enabled = true;
    });

    // Every read of a session does as `read` does until the test ends.
    // A store method, not a trigger: the suite runs on SQLite, MySQL
    // and PostgreSQL.
    function replace_session_reads(read) {
        const get = SessionStore.prototype.get;
        SessionStore.prototype.get = read;
        return {[Symbol.dispose]: function () {
            SessionStore.prototype.get = get;
        }};
    }

    // The database is gone: the read fails.
    function fail_session_reads() {
        return replace_session_reads(function (uid, callback) {
            callback(new Error('select * from `sessions` - the database is gone'));
        });
    }

    // The database hangs: the read is asked, and no answer ever comes.
    function hang_session_reads() {
        return replace_session_reads(function () {});
    }

    // The queries sent to the database until the test ends.
    function take_queries() {
        const queries = [];
        db.on('query', take);
        return {queries, [Symbol.dispose]: () => db.off('query', take)};

        function take(query) {
            queries.push(query.sql);
        }
    }

    function get(path, headers = {}) {
        return axios.get(path, {baseURL: config.public_url, headers, maxRedirects: 0, timeout: ANSWER_LIMIT_MS, validateStatus: () => true});
    }

    // A target sent as it is written: axios resolves dot segments
    // first.
    function get_raw(path, headers = {}) {
        const {hostname, port} = new URL(config.public_url);
        return new Promise(function (resolve, reject) {
            const req = http.get({hostname, port, path, headers, agent: false}, function (res) {
                let body = '';
                res.on('data', v => body += v);
                res.on('end', () => resolve({status: res.statusCode, headers: res.headers, body}));
            });
            req.on('error', reject);
        });
    }

    // What nginx or Caddy asks about a page, with the person's own
    // headers.
    function get_sidecar(page, headers = {}) {
        return get('/auth/sidecar', {'X-Original-URI': page, ...headers});
    }

    function cookie_of(ctx) {
        return Array.from(ctx.client.cookies.values()).join('; ');
    }

    // A row, not the page's post: that one looks its owner up for a
    // mail after its answer, a query among those a test counts.
    async function create_token(user_id) {
        const token = make_personal_access_token_secret();
        const now = new Date();
        await db('personal_access_tokens').insert({
            uid: random_uid_personal_access_token(),
            user_id,
            label: 'cli',
            token_hash: personal_access_token_hash(token),
            token_prefix: personal_access_token_prefix(token),
            created_at: now,
            updated_at: now,
        });
        return token;
    }

    // The app got the page's request, with nothing of Authwall's in it.
    function assert_app_answered(response) {
        assert.strictEqual(response.status, 200, JSON.stringify(response.data));
        assert.strictEqual(response.data.echo_server, 'authwall_testing_echo_server');
        assert.strictEqual(response.data.headers['x-auth-user'], undefined);
        assert.strictEqual(response.data.headers.authorization, undefined);
        assert.strictEqual(response.data.headers.cookie, undefined);
    }

    for (const [title, break_session_reads] of [['gone', fail_session_reads], ['hung', hang_session_reads]]) {
        it(`with the database ${title}, takes Ann to the help page as it takes a stranger`, async function () {
            await this.sign_in({username: 'ann', password: 'pass1234'});
            using _ = break_session_reads();

            assert_app_answered(await get('/help/'));
            assert_app_answered(await get('/help/', {Cookie: cookie_of(this)}));
        });

        it(`with the database ${title}, admits Ann's help page at the sidecar`, async function () {
            await this.sign_in({username: 'ann', password: 'pass1234'});
            using _ = break_session_reads();

            const response = await get_sidecar('/help/', {Cookie: cookie_of(this)});

            assert.strictEqual(response.status, 200);
            assert.strictEqual(response.headers['x-auth-user'], undefined);
        });
    }

    it('with the database gone, a private page and an optional one still end in an error, at the sidecar too', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const headers = {Cookie: cookie_of(this)};
        using _ = fail_session_reads();

        for (const page of ['/notes', '/news/']) {
            assert.strictEqual((await get(page, headers)).status, 500, page);
            assert.strictEqual((await get_sidecar(page, headers)).status, 500, page);
        }
    });

    it('asks the database nothing about a public page, whatever the request carries', async function () {
        const {user_id} = await this.sign_in({username: 'ann', password: 'pass1234'});
        const token = await create_token(user_id);
        using taken = take_queries();

        for (const headers of [
            {Cookie: cookie_of(this)},
            {Authorization: `Bearer ${token}`},
            {Authorization: `Bearer awp_${'0'.repeat(43)}`},
        ]) {
            const page = await get('/help/', headers);
            const sidecar = await get_sidecar('/help/', headers);
            assert.deepStrictEqual(taken.queries, [], Object.keys(headers)[0]);
            assert_app_answered(page);
            assert.strictEqual(sidecar.status, 200);
        }
    });

    it('takes no public page for a use of the session or of the token', async function () {
        const {user_id} = await this.sign_in({username: 'ann', password: 'pass1234'});
        const token = await create_token(user_id);
        const used_at = new Date(Math.floor(Date.now()/1000)*1000 - 3600*1000);
        await db('sessions').where({user_id}).update({last_seen_at: used_at});
        const before = await db('sessions').where({user_id}).first();

        await get('/help/', {Cookie: cookie_of(this)});
        await get('/help/', {Authorization: `Bearer ${token}`});
        assert.deepStrictEqual(await db('sessions').where({user_id}).first(), before);
        assert.strictEqual((await db('personal_access_tokens').where({user_id}).first()).last_used_at, null);

        // A private page is a use of either, and moves no end: a
        // sign-in lasts to its deadline, used or not.
        for (const headers of [{Cookie: cookie_of(this)}, {Authorization: `Bearer ${token}`}]) {
            assert.strictEqual((await get('/notes', headers)).data.headers['x-auth-user'], before.user_uid);
        }
        assert.notStrictEqual((await db('personal_access_tokens').where({user_id}).first()).last_used_at, null);
        const after = await db('sessions').where({user_id}).first();
        assert.ok(new Date(after.last_seen_at) > used_at);
        assert.deepStrictEqual(after.expires_at, before.expires_at);
    });

    it('asks a stranger to sign in at every path that only looks public, and takes Ann there as herself', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await this.http_get_json('/auth/status');
        const cookie = cookie_of(this);

        for (const target of [
            '/help/../notes',
            '/help/%2e%2e/notes',
            '/help/..%2fnotes',
            '/help/%252e%252e/notes',
            '/help/..;/notes',
            '/help//notes',
            '//help/notes',
            '/help/\\notes',
            '/help',
            '/HELP/notes',
            '/robots.txt/',
            '/robots.txt/../notes',
        ]) {
            const stranger = await get_raw(target);
            assert.strictEqual(stranger.status, 302, target);
            assert.match(stranger.headers.location, /^\/auth\/sign-in\?return=/, target);
            assert.strictEqual((await get_sidecar(target)).status, 401, target);

            const ann = await get_raw(target, {Cookie: cookie});
            assert.strictEqual(ann.status, 200, target);
            assert.strictEqual(JSON.parse(ann.body).headers['x-auth-user'], user_uid, target);
            const sidecar = await get_sidecar(target, {Cookie: cookie});
            assert.strictEqual(sidecar.headers['x-auth-user'], user_uid, target);
        }

        for (const headers of [{}, {Cookie: cookie}]) {
            assert.strictEqual((await get_raw('/help/#/../../notes', headers)).status, 400);
        }
        assert.strictEqual((await get_sidecar('/help/#/../../notes')).status, 401);
    });

    it('asks a stranger to sign in when the gateway\'s two headers name different pages, or none', async function () {
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const {user_uid} = await this.http_get_json('/auth/status');

        for (const headers of [
            {'X-Original-URI': '/help/', 'X-Forwarded-Uri': '/notes'},
            {'X-Original-URI': '/notes', 'X-Forwarded-Uri': '/help/'},
            {},
        ]) {
            assert.strictEqual((await get('/auth/sidecar', headers)).status, 401, JSON.stringify(headers));
            const ann = await get('/auth/sidecar', {...headers, Cookie: cookie_of(this)});
            assert.strictEqual(ann.headers['x-auth-user'], user_uid, JSON.stringify(headers));
        }
    });

    it('keeps the session of Authwall\'s own pages where every path of the app is public', async function () {
        config.public_paths = ['/*', '/auth/*', '/AUTH/*'];
        await this.sign_in({username: 'ann', password: 'pass1234'});
        const cookie = cookie_of(this);

        for (const path of ['/auth/status', '/auth/status/', '/AUTH/status', '/Auth/Status']) {
            assert.strictEqual((await get(path, {Cookie: cookie})).data.authenticated, true, path);
            assert.strictEqual((await get(path)).data.authenticated, false, path);
        }
        for (const path of ['/auth/profile', '/AUTH/profile']) {
            assert.strictEqual((await get(path)).status, 302, path);
            assert.strictEqual((await get(path, {Cookie: cookie})).status, 200, path);
        }
        assert_app_answered(await get('/notes', {Cookie: cookie}));
    });

});
