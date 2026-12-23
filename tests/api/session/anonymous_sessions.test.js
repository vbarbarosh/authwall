const assert = require('assert');
const axios = require('axios');
const config = require('../../../config');
const db = require('../../../db');
const sessions_anonymous_trim = require('../../../src/helpers/session/sessions_anonymous_trim');

const DAY = 24*60*60*1000;

// Every request that modifies req.session persists a row. Probes and asset
// fetches arrive without cookies, so each one would be a fresh 30-day row.
describe('anonymous sessions', function () {

    async function count_sessions() {
        return (await db('sessions').count('* as n').first()).n;
    }

    it('health checks and the sign-in page do not create session rows', async function () {
        const before = await count_sessions();
        for (let i = 0; i < 3; ++i) {
            await axios.get('/auth/health', {baseURL: config.public_url});
            await axios.get('/auth/sign-in', {baseURL: config.public_url});
        }
        assert.strictEqual(await count_sessions(), before);
    });

    it('an anonymous status call creates one row that expires within a day', async function () {
        const before = await count_sessions();
        const r = await axios.get('/auth/status', {baseURL: config.public_url});
        assert.ok(r.data.csrf_token);
        assert.strictEqual(await count_sessions(), before + 1);

        const row = await db('sessions').orderBy('id', 'desc').first();
        assert.strictEqual(row.user_id, null);
        assert.ok(new Date(row.expires_at).getTime() <= Date.now() + DAY + 1000);
    });

    it('a signed-in session keeps the full cookie lifetime', async function () {
        await this.sign_in({username: 'mocha', password: 'pass123'});
        const sess = await this.client.get_session();
        const row = await db('sessions').where({uid: sess.uid}).first();
        assert.ok(new Date(row.expires_at).getTime() > Date.now() + (config.cookie.max_age_days - 1)*DAY);
    });

    // AW-42: a post refused before its session was stored, which asked to
    // be told its refusal, is sent no cookie; a row for it was never used.
    it('a refused post that asks for its refusal, with no cookie, writes no row', async function () {
        const before = await count_sessions();
        const r = await axios.post('/auth/sign-in', {username: 'mocha', password: 'pass123'}, {
            baseURL: config.public_url,
            headers: {'X-Authwall-Landing': 'ask'},
            validateStatus: () => true,
        });
        assert.strictEqual(r.status, 403);
        assert.strictEqual(r.headers['set-cookie'], undefined);
        assert.strictEqual(await count_sessions(), before);
    });

    // AW-42: strangers may ask for sessions without end; past the cap, the
    // ones used longest ago go, and a signed-in session is never one of them.
    it('past the cap, the anonymous sessions used longest ago go first', async function () {
        await db('sessions').whereNull('user_id').delete();
        const {user_id} = await this.add_user({email: 'alice@myapp.test'});
        const now = Date.now();
        const rows = [
            make_session_row('signed-in-used-longest-ago', user_id, now - 5*DAY),
            make_session_row('anonymous-used-4-min-ago', null, now - 4*60*1000),
            make_session_row('anonymous-used-3-min-ago', null, now - 3*60*1000),
            make_session_row('anonymous-used-2-min-ago', null, now - 2*60*1000),
            make_session_row('anonymous-used-1-min-ago', null, now - 60*1000),
        ];
        await db('sessions').insert(rows);
        assert.strictEqual(await sessions_anonymous_trim(2), 2);
        const uids = rows.map(v => v.uid);
        assert.deepStrictEqual(await db('sessions').whereIn('uid', uids).orderBy('uid').pluck('uid'), [
            'anonymous-used-1-min-ago',
            'anonymous-used-2-min-ago',
            'signed-in-used-longest-ago',
        ]);
        assert.strictEqual(await sessions_anonymous_trim(2), 0);
    });

    it('does not advertise the framework', async function () {
        const r = await axios.get('/auth/health', {baseURL: config.public_url});
        assert.strictEqual(r.headers['x-powered-by'], undefined);
    });

});

// A session row last used at `used_ms`: an anonymous one's expiry is a day
// after its last use.
function make_session_row(uid, user_id, used_ms)
{
    const used_at = new Date(used_ms);
    return {
        uid,
        user_id,
        ip: '127.0.0.1',
        ua: 'test',
        custom: '{}',
        created_at: used_at,
        updated_at: used_at,
        last_seen_at: used_at,
        expires_at: new Date(used_ms + DAY),
    };
}
